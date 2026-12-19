import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

const daysFromNow = (n: number) => new Date(Date.now() + n * 24 * 60 * 60 * 1000);
const nameFromEmail = (email: string) =>
  email.split("@")[0].replace(/[._-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

async function seedAdmins() {
  const emails = (process.env.ADMIN_EMAILS ?? "admin@example.com")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  for (const email of emails) {
    await prisma.user.upsert({
      where: { email },
      update: { role: "ADMIN", isActive: true },
      create: { email, name: nameFromEmail(email), role: "ADMIN" },
    });
  }
  console.log(`Admins ready: ${emails.join(", ")}`);
}

async function seedSampleData() {
  const person = (email: string, role: "MANAGER" | "MEMBER") =>
    prisma.user.upsert({
      where: { email },
      update: {},
      create: { email, name: nameFromEmail(email), role },
    });

  const asha = await person("asha@example.com", "MANAGER");
  const ravi = await person("ravi@example.com", "MEMBER");
  const meera = await person("meera@example.com", "MEMBER");

  const team = await prisma.team.upsert({
    where: { name: "Platform" },
    update: {},
    create: { name: "Platform", description: "Sample team (dev data)" },
  });
  for (const [user, role] of [[asha, "LEAD"], [ravi, "MEMBER"], [meera, "MEMBER"]] as const) {
    await prisma.teamMember.upsert({
      where: { teamId_userId: { teamId: team.id, userId: user.id } },
      update: {},
      create: { teamId: team.id, userId: user.id, role },
    });
  }

  let project = await prisma.project.findFirst({ where: { name: "Customer Portal", teamId: team.id } });
  if (!project) {
    project = await prisma.project.create({
      data: {
        name: "Customer Portal",
        description: "Sample project (dev data)",
        status: "ACTIVE",
        teamId: team.id,
        ownerId: asha.id,
        startDate: daysFromNow(-20),
        targetDate: daysFromNow(25),
      },
    });
    const milestone = await prisma.milestone.create({
      data: { projectId: project.id, name: "Beta release", dueDate: daysFromNow(14) },
    });

    const rows = [
      { title: "Design login screen", who: meera, status: "DONE", due: -6, hours: 8, last: -5 },
      { title: "Build project API", who: ravi, status: "IN_PROGRESS", due: 3, hours: 16, last: -1 },
      { title: "Set up CI pipeline", who: ravi, status: "BLOCKED", due: 1, hours: 6, last: -5, reason: "Waiting for repository access" },
      { title: "Write test plan", who: asha, status: "NOT_STARTED", due: 10, hours: 4, last: 0 },
      { title: "Review dashboard mock-ups", who: asha, status: "IN_REVIEW", due: -1, hours: 3, last: -2 },
    ] as const;

    for (const r of rows) {
      const activity = await prisma.activity.create({
        data: {
          projectId: project.id,
          milestoneId: milestone.id,
          title: r.title,
          status: r.status,
          assigneeId: r.who.id,
          createdById: asha.id,
          dueDate: daysFromNow(r.due),
          estimatedHours: r.hours,
          blockedReason: "reason" in r ? r.reason : null,
          startedAt: r.status === "NOT_STARTED" ? null : daysFromNow(-8),
          completedAt: r.status === "DONE" ? daysFromNow(r.last) : null,
          lastUpdateAt: daysFromNow(r.last),
        },
      });
      if (r.status !== "NOT_STARTED") {
        await prisma.activityUpdate.create({
          data: {
            activityId: activity.id,
            authorId: r.who.id,
            fromStatus: "NOT_STARTED",
            toStatus: r.status,
            note: "reason" in r ? r.reason : "Sample update (dev data)",
            createdAt: daysFromNow(r.last),
          },
        });
      }
    }
  }
  console.log("Sample team, project, milestone and activities ready");
}

async function main() {
  await seedAdmins();
  if (process.env.NODE_ENV !== "production" && process.env.SEED_SAMPLE_DATA !== "false") {
    await seedSampleData();
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
