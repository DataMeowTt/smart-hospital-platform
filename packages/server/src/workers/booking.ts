// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type { Job } from 'bullmq';
import { Queue, Worker } from 'bullmq';
import type { BookingMaintenanceResult } from '../booking/maintenance';
import { runBookingMaintenance } from '../booking/maintenance';
import { getShardSystemRepo } from '../fhir/repo';
import { TODO_SHARD_ID } from '../fhir/sharding';
import { globalLogger } from '../logger';
import type { WorkerInitializer, WorkerInitializerOptions } from './utils';
import { defaultQueueOptions, getWorkerBullmqConfig, queueRegistry, trackJobMetrics } from './utils';

/*
 * The booking worker runs the periodic booking work once a minute: it cancels pending
 * appointments no doctor confirmed in time, closes unanswered proposals and sends reminders.
 * The schedule is a BullMQ job scheduler, so it runs once per tick however many servers there are.
 */

export const BookingQueueName = 'BookingQueue';
export const BOOKING_SCHEDULER_ID = 'booking-maintenance';
export const BOOKING_INTERVAL_MS = 60_000;

export type BookingJobData = Record<string, never>;

export const initBookingWorker: WorkerInitializer = (config, options?: WorkerInitializerOptions) => {
  const queueOptions = defaultQueueOptions(config);
  const queue = new Queue<BookingJobData>(BookingQueueName, {
    ...queueOptions,
    // A failed run is not retried: the next tick does the same work.
    defaultJobOptions: { ...queueOptions.defaultJobOptions, attempts: 1 },
  });

  let worker: Worker<BookingJobData> | undefined;
  if (options?.workerEnabled !== false) {
    worker = new Worker<BookingJobData>(
      BookingQueueName,
      trackJobMetrics('booking', execBookingJob),
      getWorkerBullmqConfig(config, 'booking', queueOptions, { concurrency: 1 })
    );
    worker.on('failed', (job, err) => globalLogger.error('Booking maintenance failed', { job: job?.id, err }));
  }

  queue
    .upsertJobScheduler(BOOKING_SCHEDULER_ID, { every: BOOKING_INTERVAL_MS }, { name: 'BookingMaintenance', data: {} })
    .catch((err) => globalLogger.error('Could not schedule booking maintenance', { err }));

  return { queue, worker, name: BookingQueueName };
};

export function getBookingQueue(): Queue<BookingJobData> | undefined {
  return queueRegistry.get(BookingQueueName);
}

export async function execBookingJob(_job?: Job<BookingJobData>): Promise<BookingMaintenanceResult> {
  // The work spans every project, so it runs as the system on the project shard
  const result = await runBookingMaintenance(getShardSystemRepo(TODO_SHARD_ID));
  if (result.expired || result.proposalsExpired || result.reminders) {
    globalLogger.info('Booking maintenance', { ...result });
  }
  return result;
}
