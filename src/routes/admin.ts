import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { encryptCookieData, decryptCookieData } from '../lib/crypto.js';

const router = Router();
router.use(requireAuth, requireAdmin);

// ---------------------------------------------------------------------------
// Deteksi cookie set yang kemungkinan tidak lengkap
// ---------------------------------------------------------------------------

/**
 * Menganalisis array cookies hasil upload admin. Tujuan: mencegah kasus
 * "session disimpan tapi Launch tetap minta login" karena cookie yang diupload
 * hanya parsial — biasanya dari export via bookmarklet (`document.cookie`)
 * yang TIDAK bisa menangkap cookie HttpOnly (mis. figmaSid, sessionid).
 *
 * Kembalikan array peringatan; kosong = tidak ada masalah terdeteksi.
 */
function analyzeCookieUpload(cookies: any[]): string[] {
  const warnings: string[] = [];

  const hasHttpOnly = cookies.some((c) => c?.httpOnly === true);
  const hasExpiration = cookies.some(
    (c) => typeof c?.expirationDate === 'number' && c.expirationDate > 0
  );
  const hasDomain = cookies.some((c) => typeof c?.domain === 'string' && c.domain.length > 0);
  const hasSameSite = cookies.some((c) => c?.sameSite);

  if (!hasHttpOnly) {
    warnings.push(
      'TIDAK ADA cookie HttpOnly. Cookie sesi (mis. figmaSid) hampir selalu HttpOnly dan tidak ' +
        'bisa di-export lewat bookmarklet/document.cookie. Gunakan Firefox addon "Export Cookies JSON" ' +
        'atau Chrome DevTools → Application → Cookies supaya Launch benar-benar ter-login.'
    );
  }
  if (!hasExpiration) {
    warnings.push(
      'Tidak ada cookie dengan expirationDate. Cookie akan menjadi session cookie di browser target ' +
        'dan hilang begitu browser ditutup — sebaiknya export lengkap dengan masa berlaku.'
    );
  }
  if (!hasDomain) {
    warnings.push('Tidak ada cookie dengan field domain — cookie berisiko tidak terpasang di host yang benar.');
  }
  if (!hasSameSite) {
    warnings.push('Tidak ada cookie dengan field sameSite. Sebaiknya export dari browser (Firefox addon) yang menyertakan metadata lengkap.');
  }

  return warnings;
}

// ---------------------------------------------------------------------------
// Validasi
// ---------------------------------------------------------------------------

const cookieObject = z
  .object({
    name: z.string().min(1, 'cookie name wajib diisi'),
    value: z.any(),
  })
  .passthrough(); // biarkan field lain (domain, path, secure, dst) lolos

const upsertSessionSchema = z.object({
  appId: z.number().int().positive(),
  cookieJson: z.union([z.string(), z.array(cookieObject)]),
});

const appSchema = z.object({
  name: z.string().min(1),
  slug: z.string().min(1),
  url: z.string().url(),
  icon: z.string().optional().default('🔗'),
  color: z.string().optional().default('#6366f1'),
  category: z.string().optional().default('General'),
  cookieDomain: z.string().optional().default(''),
  order: z.number().int().optional().default(0),
});

// ---------------------------------------------------------------------------
// Aplikasi (CRUD)
// ---------------------------------------------------------------------------

// GET /api/admin/apps
router.get('/apps', async (_req, res, next) => {
  try {
    const apps = await prisma.app.findMany({
      orderBy: { order: 'asc' },
      include: {
        session: {
          select: {
            updatedAt: true,
            updatedBy: { select: { name: true } },
          },
        },
      },
    });
    return res.json({
      apps: apps.map((app) => ({
        id: app.id,
        name: app.name,
        slug: app.slug,
        url: app.url,
        icon: app.icon,
        color: app.color,
        category: app.category,
        cookieDomain: app.cookieDomain,
        order: app.order,
        hasSession: Boolean(app.session),
        sessionUpdatedAt: app.session?.updatedAt ?? null,
        sessionUpdatedBy: app.session?.updatedBy?.name ?? null,
      })),
    });
  } catch (e) {
    return next(e);
  }
});

// POST /api/admin/apps
router.post('/apps', async (req, res, next) => {
  try {
    const parsed = appSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Payload tidak valid', details: parsed.error.flatten().fieldErrors });
    }
    const app = await prisma.app.create({ data: parsed.data });
    return res.status(201).json({ ok: true, app: { id: app.id, name: app.name, slug: app.slug } });
  } catch (e: any) {
    if (e?.code === 'P2002') {
      return res.status(409).json({ error: 'Slug aplikasi sudah dipakai' });
    }
    return next(e);
  }
});

// PUT /api/admin/apps/:id
router.put('/apps/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const parsed = appSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Payload tidak valid', details: parsed.error.flatten().fieldErrors });
    }
    const app = await prisma.app.update({ where: { id }, data: parsed.data });
    return res.json({ ok: true, app: { id: app.id, name: app.name, slug: app.slug } });
  } catch (e: any) {
    if (e?.code === 'P2025') return res.status(404).json({ error: 'App tidak ditemukan' });
    return next(e);
  }
});

// DELETE /api/admin/apps/:id
router.delete('/apps/:id', async (req, res, next) => {
  try {
    await prisma.app.delete({ where: { id: Number(req.params.id) } });
    return res.json({ ok: true });
  } catch (e: any) {
    if (e?.code === 'P2025') return res.status(404).json({ error: 'App tidak ditemukan' });
    return next(e);
  }
});

// ---------------------------------------------------------------------------
// Session / Cookie
// ---------------------------------------------------------------------------

// GET /api/admin/sessions/:appId — ambil cookie tersimpan (terdekripsi) untuk
// dimuat ke halaman Admin agar bisa diedit sebelum disimpan ulang.
// Hanya admin (router sudah requireAdmin). Nilai cookie dikirim apa adanya
// karena admin memang yang mengupload & mengelola session.
router.get('/sessions/:appId', async (req, res, next) => {
  try {
    const appId = Number(req.params.appId);
    if (!Number.isInteger(appId) || appId <= 0) {
      return res.status(400).json({ error: 'appId tidak valid' });
    }

    const session = await prisma.session.findUnique({
      where: { appId },
      include: { app: true },
    });

    if (!session) {
      return res.status(404).json({ error: 'Session tidak ditemukan untuk aplikasi ini.' });
    }

    let cookies: unknown;
    try {
      cookies = JSON.parse(decryptCookieData(session.cookieData));
    } catch (e) {
      return res.status(500).json({
        error: 'Gagal mendekripsi cookies tersimpan',
        detail: e instanceof Error ? e.message : String(e),
      });
    }

    return res.json({
      app: { id: session.app.id, name: session.app.name, url: session.app.url },
      cookies: Array.isArray(cookies) ? cookies : [],
      updatedAt: session.updatedAt,
    });
  } catch (e) {
    return next(e);
  }
});

// POST /api/admin/sessions — upload / update cookies untuk satu app
router.post('/sessions', async (req, res, next) => {
  try {
    const parsed = upsertSessionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Payload tidak valid', details: parsed.error.flatten().fieldErrors });
    }

    const { appId, cookieJson } = parsed.data;

    const app = await prisma.app.findUnique({ where: { id: appId } });
    if (!app) return res.status(404).json({ error: 'App tidak ditemukan' });

    let cookies: unknown;
    if (typeof cookieJson === 'string') {
      try {
        cookies = JSON.parse(cookieJson);
      } catch {
        return res.status(400).json({ error: 'cookieJson harus berupa JSON array yang valid' });
      }
    } else {
      cookies = cookieJson;
    }

    if (!Array.isArray(cookies) || cookies.length === 0) {
      return res.status(400).json({ error: 'cookieJson harus berupa array cookies yang tidak kosong' });
    }

    for (const c of cookies) {
      if (!c || typeof c.name !== 'string' || !c.name) {
        return res.status(400).json({ error: 'Setiap cookie wajib memiliki field "name" (string)' });
      }
      if (c.value === undefined || c.value === null) {
        return res.status(400).json({ error: `Cookie "${c.name}" tidak memiliki "value"` });
      }
    }

    const encrypted = encryptCookieData(JSON.stringify(cookies));

    const userId = Number(req.user!.sub);

    const session = await prisma.session.upsert({
      where: { appId },
      create: { appId, cookieData: encrypted, updatedById: userId },
      update: { cookieData: encrypted, updatedById: userId },
    });

    // Beri tahu admin kalau cookie yang diupload kemungkinan parsial/tidak akan login.
    const warnings = analyzeCookieUpload(cookies);

    return res.json({
      ok: true,
      sessionId: session.id,
      appId,
      appName: app.name,
      cookieCount: cookies.length,
      warnings,
    });
  } catch (e) {
    return next(e);
  }
});

// DELETE /api/admin/sessions/:appId — hapus session cookie sebuah app
router.delete('/sessions/:appId', async (req, res, next) => {
  try {
    const appId = Number(req.params.appId);
    await prisma.session.deleteMany({ where: { appId } });
    return res.json({ ok: true, appId });
  } catch (e) {
    return next(e);
  }
});

export default router;
