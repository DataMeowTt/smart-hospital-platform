// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type { WithId } from '@medplum/core';
import type { Appointment, Reference, Task } from '@medplum/fhirtypes';
import { useMedplum, useResource } from '@medplum/react';
import type { JSX } from 'react';
import { useState } from 'react';
import { showErrorNotification } from '../../utils/notifications';
import { AppointmentDetails } from '../schedule/AppointmentDetails';

interface RelatedAppointmentProps {
  readonly task: Task;
  readonly onTaskChange?: (task: Task) => void;
}

export function RelatedAppointment(props: RelatedAppointmentProps): JSX.Element | null {
  const { task, onTaskChange } = props;
  const medplum = useMedplum();
  const loaded = useResource(task.focus as Reference<Appointment>);
  const [updated, setUpdated] = useState<WithId<Appointment>>();
  const appointment = updated ?? loaded;

  if (!appointment) {
    return null;
  }

  const handleChange = (value: WithId<Appointment>): void => {
    setUpdated(value);
    // The server closes the task together with the appointment
    medplum
      .readResource('Task', task.id as string, { cache: 'reload' })
      .then(onTaskChange)
      .catch(showErrorNotification);
  };

  return <AppointmentDetails appointment={appointment} onChange={handleChange} hideEncounterForm />;
}
