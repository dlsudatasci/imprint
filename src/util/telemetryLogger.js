import { connectToDatabase } from "@/util/mongodb";

/**
 * Adds one event to `telemetry_logs`, the study's record of how people work.
 *
 * - The fields are open: `event` names the type, and the rest depends on it. Older rows
 *   have fewer.
 * - A photo sent again is IMAGE_RESUBMITTED, so IMAGE_SUBMITTED counts each photo once.
 * - It never throws, since a failed log must not cost someone their work. So gaps are
 *   silent.
 *
 * @param {Object} eventPayload - Event fields; `event` names the type.
 */
export async function logTelemetryEvent(eventPayload) {
    try {
        const { db } = await connectToDatabase();

        // Timestamp first so a caller passing its own overrides this default
        const payloadWithTime = {
            timestamp: new Date(),
            ...eventPayload,
        };

        await db.collection("telemetry_logs").insertOne(payloadWithTime);
    } catch (err) {
        console.error(`[Telemetry Error] Failed to write event ${eventPayload.event} to DB:`, err);
    }
}
