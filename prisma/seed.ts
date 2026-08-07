import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  // --- User default -------------------------------------------------------
  const adminPassword = await bcrypt.hash('admin123', 10);
  const memberPassword = await bcrypt.hash('member123', 10);

  await prisma.user.upsert({
    where: { email: 'admin@internal.dev' },
    update: {},
    create: {
      email: 'admin@internal.dev',
      name: 'Admin Internal',
      passwordHash: adminPassword,
      role: 'ADMIN',
    },
  });

  await prisma.user.upsert({
    where: { email: 'member@internal.dev' },
    update: {},
    create: {
      email: 'member@internal.dev',
      name: 'Member Tim',
      passwordHash: memberPassword,
      role: 'MEMBER',
    },
  });

  // --- Aplikasi seed --------------------------------------------------------
  const apps = [
    { name: 'Figma', slug: 'figma', url: 'https://www.figma.com', icon: '🎨', color: '#A259FF', category: 'Design', cookieDomain: 'figma.com', order: 1 },
    { name: 'ChatGPT', slug: 'chatgpt', url: 'https://chatgpt.com', icon: '🤖', color: '#10A37F', category: 'AI', cookieDomain: 'chatgpt.com', order: 2 },
    { name: 'Canva', slug: 'canva', url: 'https://www.canva.com', icon: '✨', color: '#00C4CC', category: 'Design', cookieDomain: 'canva.com', order: 3 },
    { name: 'Notion', slug: 'notion', url: 'https://www.notion.so', icon: '📝', color: '#2E2E2E', category: 'Productivity', cookieDomain: 'notion.so', order: 4 },
    { name: 'Slack', slug: 'slack', url: 'https://app.slack.com', icon: '💬', color: '#611F69', category: 'Communication', cookieDomain: 'slack.com', order: 5 },
    { name: 'Linear', slug: 'linear', url: 'https://linear.app', icon: '📈', color: '#5E6AD2', category: 'Productivity', cookieDomain: 'linear.app', order: 6 },
  ];

  for (const app of apps) {
    await prisma.app.upsert({
      where: { slug: app.slug },
      update: app,
      create: app,
    });
  }

  console.log('Seed selesai ✅');
  console.log('  Admin  : admin@internal.dev / admin123');
  console.log('  Member : member@internal.dev / member123');
  console.log(`  Apps   : ${apps.length} aplikasi (Figma, ChatGPT, Canva, Notion, Slack, Linear)`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
