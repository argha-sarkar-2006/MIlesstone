import type { Job } from "bullmq";
import nodemailer from "nodemailer";
import { withSystem } from "../../src/shared/db/context";

export async function processNotificationsJob(job: Job) {
  const notificationId = job.data?.notificationId as string | undefined;
  if (!notificationId) return;

  await withSystem("notifications.dispatch", async (tx) => {
    const n = await tx.notification.findUnique({
      where: { id: notificationId },
      include: { user: { select: { email: true } } },
    });
    if (!n || n.status !== "PENDING") return;

    if (n.channel === "EMAIL" && process.env.NOTIFICATION_EMAIL_ENABLED === "true" && n.user.email) {
      const transport = nodemailer.createTransport(process.env.EMAIL_SERVER ?? "smtp://localhost:1025");
      await transport.sendMail({
        from: process.env.EMAIL_FROM ?? "noreply@milestonelock.local",
        to: n.user.email,
        subject: n.title,
        text: n.body,
      });
    }

    await tx.notification.update({
      where: { id: n.id },
      data: { status: "SENT", sentAt: new Date() },
    });
  });
}
