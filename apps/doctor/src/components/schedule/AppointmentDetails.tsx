// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Alert, Button, Divider, Group, Loader, Stack, Text, Tooltip } from '@mantine/core';
import type { WithId } from '@medplum/core';
import {
  createReference,
  EMPTY,
  formatDateTime,
  getExtension,
  getReferenceString,
  isDefined,
  isOk,
  isReference,
  isResource,
  parseReference,
  resolveId,
  ServiceTypeReferenceURI,
} from '@medplum/core';
import type { Appointment, Bundle, CodeableConcept, Patient, Slot } from '@medplum/fhirtypes';
import {
  CodeableConceptDisplay,
  Form,
  MedplumLink,
  OperationOutcomeAlert,
  ResourceAvatar,
  ResourceInput,
  ResourceName,
  useMedplum,
} from '@medplum/react';
import { useSearchOne } from '@medplum/react-hooks';
import { IconCalendarRepeat, IconClockHour4, IconFileCheck, IconNotes, IconTrash, IconUserX } from '@tabler/icons-react';
import type { JSX } from 'react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import {
  announceCancelled,
  formatMinutesLeft,
  getConfirmDeadline,
  getMinutesLeft,
  getReplacedReference,
  isPatientBooking,
  URGENT_MINUTES,
} from '../../utils/booking';
import { encounterUrl } from '../../utils/encounter';
import { showErrorNotification } from '../../utils/notifications';
import classes from './AppointmentDetails.module.css';
import { CreateEncounterForm } from './CreateEncounterForm';
import { ProposeTimesModal } from './ProposeTimesModal';
import { DeclineRescheduleButton, RescheduleRequestAlert } from './RescheduleRequest';
import { WaitlistQueue } from './WaitlistQueue';

// Medplum `serviceType` values may include an extension linking to a
// HealthcareService; if present, use that as our display name first.
// Fall back to normal CodeableConcept display otherwise.
function ServiceTypeDisplay(props: { value: CodeableConcept }): JSX.Element {
  const { value } = props;

  const ext = getExtension(value, ServiceTypeReferenceURI);
  if (ext?.valueReference?.display) {
    return <>{ext.valueReference.display}</>;
  }
  return <CodeableConceptDisplay value={value} />;
}

/**
 * Shows when a pending patient booking is cancelled automatically if nobody confirms it.
 * @param props - The component props.
 * @param props.deadline - The confirmation deadline.
 * @param props.reschedule - True if the patient is waiting for a request to move a visit.
 * @returns The alert.
 */
function ConfirmDeadline(props: { readonly deadline: Date; readonly reschedule?: boolean }): JSX.Element {
  const { deadline, reschedule } = props;
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);
  const minutesLeft = getMinutesLeft(deadline, now);
  return (
    <Alert
      color={minutesLeft < URGENT_MINUTES ? 'red' : 'yellow'}
      icon={<IconClockHour4 size={16} />}
      title={reschedule ? 'Bệnh nhân đang chờ duyệt đổi lịch' : 'Bệnh nhân đang chờ xác nhận'}
    >
      Tự hủy lúc {formatDateTime(deadline.toISOString())} ({formatMinutesLeft(minutesLeft)}) nếu chưa xác nhận.
    </Alert>
  );
}

type UpdateAppointmentFormProps = {
  appointment: WithId<Appointment>;
};

function UpdateAppointmentForm(props: UpdateAppointmentFormProps): JSX.Element {
  const medplum = useMedplum();
  const [patient, setPatient] = useState<Patient | undefined>(undefined);

  const { appointment } = props;
  const handleSubmit = useCallback(async () => {
    if (!patient) {
      return;
    }
    const updated = {
      ...appointment,
      participant: [
        ...appointment.participant,
        {
          actor: createReference(patient),
          status: 'tentative',
        },
      ],
    } satisfies Appointment;

    try {
      await medplum.updateResource(updated);
    } catch (error) {
      showErrorNotification(error);
    }
  }, [medplum, patient, appointment]);

  return (
    <Form onSubmit={handleSubmit}>
      <Stack gap="md">
        <ResourceInput
          label="Patient"
          resourceType="Patient"
          name="Patient-id"
          required={true}
          onChange={(value) => setPatient(value as Patient)}
        />

        <Button fullWidth type="submit">
          Update Appointment
        </Button>
      </Stack>
    </Form>
  );
}

type AppointmentDetailsProps = {
  appointment: WithId<Appointment>;
  onChange?: (appointment: WithId<Appointment>) => void;
  hideEncounterForm?: boolean;
};

export function AppointmentDetails(props: AppointmentDetailsProps): JSX.Element {
  const { appointment, onChange } = props;
  const medplum = useMedplum();

  const [encounter, encounterLoading, encounterOutcome] = useSearchOne(
    'Encounter',
    {
      appointment: getReferenceString(appointment),
    },
    {
      // Disable debouncer for faster encounter loading. This search is not driven by
      // keyboard input and so won't benefit from debouncing.
      debounceMs: 0,
    }
  );

  const cancellable =
    appointment.status === 'booked' || appointment.status === 'pending' || appointment.status === 'proposed';
  const cancelTooltip = cancellable ? null : `Can't cancel appointment with status "${appointment.status}"`;
  const [cancelLoading, setCancelLoading] = useState(false);

  const handleCancel = useCallback(async () => {
    setCancelLoading(true);
    try {
      const updated = await medplum.post<WithId<Appointment>>(
        medplum.fhirUrl('Appointment', appointment.id, '$cancel')
      );
      // $cancel is a custom operation, so the client cannot classify its modifications
      // itself; announce them to invalidate caches and notify interested components.
      medplum.notifyResourceModified({
        resourceType: 'Appointment',
        operation: 'update',
        id: updated.id,
        resource: updated,
      });

      // The $cancel operation soft-deletes the appointment's slots, but does
      // not return any kind of tombstone for them, so we read the remaining
      // pointers from the appointment resource and mark them as deleted.
      updated.slot?.forEach((slot) => {
        medplum.notifyResourceModified({ resourceType: 'Slot', operation: 'delete', id: resolveId(slot) });
      });
      onChange?.(updated);
    } catch (err) {
      showErrorNotification(err);
    } finally {
      setCancelLoading(false);
    }
  }, [medplum, appointment, onChange]);

  const confirmable = appointment.status === 'pending';
  // A patient's request to move a confirmed visit: confirming it approves the move
  const replaced = confirmable ? getReplacedReference(appointment) : undefined;
  const [confirmLoading, setConfirmLoading] = useState(false);
  const handleConfirm = useCallback(async () => {
    if (!confirmable) {
      console.error(new Error(`handleConfirm called from non confirmable status '${appointment.status}'`));
      return;
    }
    setConfirmLoading(true);
    try {
      const updated = await medplum.post<Bundle<WithId<Appointment> | WithId<Slot>>>(
        medplum.fhirUrl('Appointment', appointment.id, '$confirm')
      );
      const updatedResources = updated.entry?.map((entry) => entry.resource) ?? EMPTY;
      const updatedAppointment = updatedResources.find((res) => isResource<Appointment>(res, 'Appointment'));
      const updatedSlots = updatedResources.filter((res) => isResource<Slot>(res, 'Slot'));
      // $confirm is a custom operation, so the client cannot classify its modifications
      // itself; announce them to invalidate caches and notify interested components.
      medplum.notifyResourceModified({
        resourceType: 'Appointment',
        operation: 'update',
        id: updatedAppointment?.id,
        resource: updatedAppointment,
      });
      updatedSlots.forEach((slot) => {
        medplum.notifyResourceModified({
          resourceType: 'Slot',
          operation: 'update',
          id: slot.id,
          resource: slot,
        });
      });
      if (replaced) {
        // The server cancelled the old visit as part of the move
        announceCancelled(
          medplum,
          await medplum.readReference<Appointment>({ reference: replaced }, { cache: 'reload' })
        );
      }
      if (updatedAppointment) {
        onChange?.(updatedAppointment);
      }
    } catch (err) {
      showErrorNotification(err);
    } finally {
      setConfirmLoading(false);
    }
  }, [medplum, appointment, confirmable, replaced, onChange]);

  // A visit that has started can be marked as missed, so the no-show rate can be counted
  const noshowable =
    ['booked', 'arrived', 'checked-in'].includes(appointment.status) &&
    !!appointment.start &&
    new Date(appointment.start).getTime() <= Date.now();
  const [noshowLoading, setNoshowLoading] = useState(false);
  const handleNoshow = useCallback(async () => {
    setNoshowLoading(true);
    try {
      onChange?.(await medplum.updateResource({ ...appointment, status: 'noshow' }));
    } catch (err) {
      showErrorNotification(err);
    } finally {
      setNoshowLoading(false);
    }
  }, [medplum, appointment, onChange]);

  const deadline = getConfirmDeadline(appointment);
  const proposable = confirmable && isPatientBooking(appointment) && !replaced;
  const [proposeOpened, setProposeOpened] = useState(false);

  const sortedParticipants = appointment.participant
    .map((participant) => {
      const actor = participant.actor;
      if (!isReference(actor)) {
        return undefined;
      }
      const [resourceType] = parseReference(actor);
      return { actor, resourceType };
    })
    .filter(isDefined)
    .sort((a, b) => (a.resourceType === 'Patient' ? 0 : 1) - (b.resourceType === 'Patient' ? 0 : 1));

  // If there is a "Patient" participant, we sorted it to the front of the list, so we can
  // check just the first entry.
  const hasPatient = sortedParticipants[0]?.resourceType === 'Patient';

  return (
    <Stack gap="md" className={classes.AppointmentDetails}>
      <Divider />

      {replaced && <RescheduleRequestAlert appointment={appointment} replaced={replaced} />}
      {deadline && <ConfirmDeadline deadline={deadline} reschedule={!!replaced} />}

      {!hasPatient && <UpdateAppointmentForm appointment={props.appointment} />}

      {sortedParticipants.map(({ actor, resourceType }, index) => {
        return (
          <Group align="center" gap="sm" key={`${actor.reference ?? ''}_${index}`}>
            <MedplumLink to={actor} tabIndex={-1}>
              <ResourceAvatar value={actor} size={48} radius={48} />
            </MedplumLink>
            <div>
              <ResourceName value={actor} size="lg" fw={800} link />
              <Text size="xs" c="dimmed">
                {resourceType}
              </Text>
            </div>
          </Group>
        );
      })}

      <Divider />

      <dl className={classes.metadata}>
        <dt>Appointment Start</dt>
        <dd>{formatDateTime(props.appointment.start)}</dd>

        <dt>Appointment End</dt>
        <dd>{formatDateTime(props.appointment.end)}</dd>

        {(props.appointment.serviceType ?? EMPTY).length > 0 && (
          <>
            <dt>Service Type</dt>
            {(props.appointment.serviceType ?? EMPTY).map((serviceType, index) => (
              <dd key={index}>
                <ServiceTypeDisplay value={serviceType} />
              </dd>
            ))}
          </>
        )}

        {props.appointment.reasonCode?.[0]?.text && (
          <>
            <dt>Reason</dt>
            <dd>{props.appointment.reasonCode[0].text}</dd>
          </>
        )}
      </dl>

      {hasPatient && <WaitlistQueue appointment={appointment} />}

      <Divider />

      {encounterLoading && (
        <Group justify="center">
          <Loader size="sm" />
        </Group>
      )}
      <OperationOutcomeAlert outcome={encounterOutcome} title="Loading Encounter failed" />
      {!props.hideEncounterForm &&
        hasPatient &&
        !encounter &&
        !encounterLoading &&
        encounterOutcome &&
        isOk(encounterOutcome) && <CreateEncounterForm appointment={appointment} />}

      <Divider />

      {encounter && (
        <Button
          component={Link}
          to={encounterUrl(encounter)}
          leftSection={<IconNotes size={16} />}
          variant="outline"
          color="dark"
        >
          View Encounter
        </Button>
      )}
      {confirmable && (
        <Button
          loading={confirmLoading}
          onClick={handleConfirm}
          variant="outline"
          leftSection={<IconFileCheck size={16} />}
        >
          {replaced ? 'Duyệt đổi lịch' : 'Confirm Appointment'}
        </Button>
      )}
      {replaced && <DeclineRescheduleButton appointment={appointment} onDeclined={onChange} />}
      {proposable && (
        <>
          <Button
            onClick={() => setProposeOpened(true)}
            variant="outline"
            color="orange"
            leftSection={<IconCalendarRepeat size={16} />}
          >
            Đề xuất giờ khác
          </Button>
          <ProposeTimesModal
            appointment={appointment}
            opened={proposeOpened}
            onClose={() => setProposeOpened(false)}
            onProposed={(updated) => onChange?.(updated)}
          />
        </>
      )}
      {noshowable && (
        <Button
          loading={noshowLoading}
          onClick={handleNoshow}
          variant="outline"
          color="gray"
          leftSection={<IconUserX size={16} />}
        >
          Bệnh nhân không đến
        </Button>
      )}
      <Tooltip label={cancelTooltip} disabled={!cancelTooltip}>
        <Button
          loading={cancelLoading}
          onClick={handleCancel}
          variant="outline"
          color="red"
          leftSection={<IconTrash size={16} />}
          data-disabled={!cancellable}
        >
          Cancel Visit
        </Button>
      </Tooltip>
    </Stack>
  );
}
