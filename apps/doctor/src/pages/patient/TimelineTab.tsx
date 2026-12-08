// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Loader } from '@mantine/core';
import { PatientTimeline, useMedplum } from '@medplum/react';
import type { JSX } from 'react';
import { usePatient } from '../../hooks/usePatient';
import { getPrimaryDoctorTag, NOT_PATIENT_CHAT } from '../../utils/primary-doctor';

export function TimelineTab(): JSX.Element {
  const medplum = useMedplum();
  const patient = usePatient();
  if (!patient) {
    return <Loader />;
  }
  // Admins can read every chat, so leave chats out of their timeline
  const hideChats = medplum.isProjectAdmin() && getPrimaryDoctorTag(medplum);
  return <PatientTimeline patient={patient} communicationFilters={hideChats ? NOT_PATIENT_CHAT : undefined} />;
}
