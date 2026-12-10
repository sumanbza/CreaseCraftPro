// Session reminders: push a notification before a planned personal session.
//
// The app stores, on each personal_plans document, `reminderAt` (ISO time to
// send, worked out on the player's device in their own time zone) and
// `reminderSent: false`. Every 15 minutes the scheduled function sends any
// reminder that is due (up to an hour late, so a missed run still delivers)
// and marks it sent so it never goes twice.

const LOOKBACK_MINUTES = 60;

const formatTime = (hhmm) => {
  if (!/^\d{1,2}:\d{2}$/.test(hhmm || "")) return "";
  const [h, m] = hhmm.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
};

function reminderMessage(plan) {
  const at = formatTime(plan.startTime);
  const parts = [];
  if (Number(plan.balls) > 0) parts.push(`${plan.balls} balls`);
  if (plan.rpe) parts.push(`effort ${plan.rpe}/10`);
  return {
    title: `⏰ ${plan.title || "Training session"}${at ? ` at ${at}` : ""}`,
    body: `${parts.length ? `Planned: ${parts.join(" · ")}. ` : ""}Tap to open your Training Planner.`,
  };
}

/**
 * Sends due reminders. Returns { checked, sent, skipped }.
 * deps: { db (admin Firestore), messaging ({ send(message) }), now (Date) }
 */
async function sendDueReminders({ db, messaging, now = new Date(), lookbackMinutes = LOOKBACK_MINUTES }) {
  const to = now.toISOString();
  const from = new Date(now.getTime() - lookbackMinutes * 60000).toISOString();
  const snap = await db.collection("personal_plans")
    .where("reminderAt", ">", from)
    .where("reminderAt", "<=", to)
    .get();

  const result = { checked: snap.size, sent: 0, skipped: 0 };
  const tokenCache = new Map();

  for (const docSnap of snap.docs) {
    const plan = docSnap.data();
    if (plan.reminderSent === true) continue;
    let outcome = "skipped";
    if (plan.status !== "SKIPPED" && plan.userId) {
      if (!tokenCache.has(plan.userId)) {
        const user = await db.collection("users").doc(plan.userId).get();
        const u = user.exists ? user.data() : {};
        tokenCache.set(plan.userId, u.fcmPushEnabled && u.fcmToken ? u.fcmToken : null);
      }
      const token = tokenCache.get(plan.userId);
      if (token) {
        try {
          await messaging.send({ token, notification: reminderMessage(plan) });
          outcome = "sent";
        } catch (err) {
          console.error(`Reminder for ${docSnap.id} failed:`, err.message);
          outcome = "failed";
        }
      }
    }
    // Mark it handled either way so it is never retried or sent twice.
    await docSnap.ref.update({ reminderSent: true, reminderOutcome: outcome, reminderHandledAt: now.toISOString() });
    if (outcome === "sent") result.sent += 1; else result.skipped += 1;
  }
  return result;
}

module.exports = { sendDueReminders, reminderMessage };
