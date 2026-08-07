import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import { decryptCookieData } from '../lib/crypto.js';

const router = Router();

/**
 * GET /api/sessions/:appId/cookies
 *
 * Endpoint khusus untuk Chrome Extension. Mengembalikan cookies yang SUDAH
 * didekripsi (AES-256-GCM) untuk satu aplikasi. Wajib header Authorization:
 *   Authorization: Bearer <jwt-token>
 */
router.get('/:appId/cookies', requireAuth, async (req, res, next) => {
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
      return res.status(404).json({
        error: 'Session tidak ditemukan. Minta admin untuk mengupload cookies aplikasi ini.',
      });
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

    if (!Array.isArray(cookies)) {
      return res.status(500).json({ error: 'Data cookies tersimpan tidak valid' });
    }

    return res.json({
      app: {
        id: session.app.id,
        name: session.app.name,
        url: session.app.url,
        cookieDomain: session.app.cookieDomain,
      },
      cookies,
      updatedAt: session.updatedAt,
    });
  } catch (e) {
    return next(e);
  }
});

export default router;
