// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0

import type { WithId } from '@medplum/core';
import { allOk, badRequest, OperationOutcomeError } from '@medplum/core';
import type { FhirRequest, FhirResponse } from '@medplum/fhir-router';
import type { Appointment, CodeableConcept } from '@medplum/fhirtypes';
import { closeBookingTasks } from '../../booking/tasks';
import { getAuthenticatedContext } from '../../context';
import { withPaths } from '../../util/withpath';
import type { Repository } from '../repo';
import { makeOperationDefinition } from './definitions';
import { buildOutputParameters, parseInputParameters } from './utils/parameters';
import { assertAllLoaded } from './utils/scheduling';

const cancelOperation = makeOperationDefinition(
  { scope: 'instance', resource: 'Appointment' },
  {
    name: 'cancel',
    code: 'cancel',
    parameter: [
      { use: 'in', name: 'cancelationReason', type: 'CodeableConcept', min: 0, max: '1' },
      { use: 'out', name: 'return', type: 'Appointment', min: 1, max: '1' },
    ],
  }
);

type CancelParameters = {
  cancelationReason?: CodeableConcept;
};

/**
 * Handles HTTP requests for the Appointment $cancel operation.
 *
 * Endpoints:
 *   [fhir base]/Appointment/:id/$cancel
 *
 * @experimental - Scheduling Beta API
 * @param req - The FHIR request.
 * @returns The FHIR response.
 */
export async function appointmentCancelHandler(req: FhirRequest): Promise<FhirResponse> {
  const ctx = getAuthenticatedContext();
  const params = parseInputParameters<CancelParameters>(cancelOperation, req);
  const appointmentId = req.params.id;

  const updatedAppointment = await cancelAppointment(ctx.repo, appointmentId, params.cancelationReason);

  return [allOk, buildOutputParameters(cancelOperation, updatedAppointment)];
}

/**
 * Cancels an appointment and frees its slots.
 * @param repo - The repository to use.
 * @param appointmentId - The appointment id.
 * @param cancelationReason - Optional reason.
 * @returns The cancelled appointment.
 */
export async function cancelAppointment(
  repo: Repository,
  appointmentId: string,
  cancelationReason?: CodeableConcept
): Promise<WithId<Appointment>> {
  return repo.withTransaction(
    async (txRepo) => {
      const appointment = await txRepo.readResource<Appointment>('Appointment', appointmentId);
      const slots = await txRepo
        .readReferences(appointment.slot ?? [])
        .then((slots) => withPaths(slots, 'appointment.slot'));
      assertAllLoaded(slots, 'Loading slots failed');

      if (appointment.status !== 'pending' && appointment.status !== 'booked') {
        throw new OperationOutcomeError(badRequest(`Appointment cannot be canceled in '${appointment.status}' status`));
      }

      appointment.status = 'cancelled';
      if (cancelationReason) {
        appointment.cancelationReason = cancelationReason;
      }

      const updatedAppointment = await txRepo.updateResource(appointment);
      await Promise.all(slots.map((slot) => txRepo.deleteResource('Slot', slot.id)));
      await closeBookingTasks(txRepo, updatedAppointment, 'cancelled');
      return updatedAppointment;
    },
    {
      resourceTypes: ['Appointment', 'Slot', 'Task'],
      source: 'appointmentCancelHandler',
      serializable: true,
    }
  );
}
