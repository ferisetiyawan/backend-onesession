import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

// GET /api/apps — daftar aplikasi yang tersedia (untuk member & admin)
router.get('/', requireAuth, async (_req, res, next) => {
  try {
    const apps = await prisma.app.findMany({
      orderBy: [{ order: 'asc' }, { name: 'asc' }],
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
        hasSession: Boolean(app.session),
        sessionUpdatedAt: app.session?.updatedAt ?? null,
        sessionUpdatedBy: app.session?.updatedBy?.name ?? null,
      })),
    });
  } catch (e) {
    return next(e);
  }
});

export default router;
