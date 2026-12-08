// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Alert, Box, Button, Group, Loader, Stack, Text, Title } from '@mantine/core';
import { showNotification } from '@mantine/notifications';
import { createReference, formatHumanName, normalizeErrorString } from '@medplum/core';
import type { Practitioner } from '@medplum/fhirtypes';
import { ResourceAvatar, ResourceName, useMedplum, useSearchResources } from '@medplum/react';
import { IconCircleCheck, IconCircleOff } from '@tabler/icons-react';
import type { JSX } from 'react';
import { useState } from 'react';
import { InfoSection } from '../../components/InfoSection';

export function Provider(): JSX.Element {
  const medplum = useMedplum();
  // getProfile() is not refreshed after edits, so read the current patient
  const [patient, setPatient] = useState(() =>
    medplum.readResource('Patient', medplum.getProfile()?.id as string).read()
  );
  const [choosing, setChoosing] = useState(false);
  const [saving, setSaving] = useState(false);
  const currentProvider = patient.generalPractitioner?.[0];

  async function chooseProvider(practitioner: Practitioner): Promise<void> {
    setSaving(true);
    try {
      const updatedPatient = await medplum.patchResource('Patient', patient.id, [
        { op: 'add', path: '/generalPractitioner', value: [createReference(practitioner)] },
      ]);
      setPatient(updatedPatient);
      setChoosing(false);
      showNotification({ icon: <IconCircleCheck />, title: 'Success', message: 'Provider updated' });
    } catch (err) {
      showNotification({
        color: 'red',
        icon: <IconCircleOff />,
        title: 'Error',
        message: normalizeErrorString(err),
      });
    } finally {
      setSaving(false);
    }
  }

  if (currentProvider && !choosing) {
    return (
      <Box p="xl">
        <Title mb="lg">My Provider</Title>
        <InfoSection title="My Primary Care Provider">
          <Box p="xl">
            <Stack align="center">
              <ResourceAvatar size={200} radius={100} value={currentProvider} />
              <Title order={2}>
                <ResourceName value={currentProvider} />
              </Title>
              <Button size="lg" onClick={() => setChoosing(true)}>
                Choose a Primary Care Provider
              </Button>
            </Stack>
          </Box>
        </InfoSection>
      </Box>
    );
  }

  return (
    <Box p="xl">
      <Title mb="lg">Choose a provider</Title>
      <InfoSection title="My Primary Care Provider">
        <Stack pt="xl">
          <ProviderList disabled={saving} onChoose={chooseProvider} />
          {currentProvider && (
            <Button variant="default" mr="auto" disabled={saving} onClick={() => setChoosing(false)}>
              Cancel
            </Button>
          )}
        </Stack>
      </InfoSection>
    </Box>
  );
}

interface ProviderListProps {
  readonly disabled: boolean;
  readonly onChoose: (practitioner: Practitioner) => Promise<void>;
}

function ProviderList({ disabled, onChoose }: ProviderListProps): JSX.Element {
  const [practitioners, loading, outcome] = useSearchResources('Practitioner', 'active:not=false&_count=100');

  if (loading || !outcome) {
    return <Loader />;
  }

  if (!practitioners) {
    return (
      <Alert color="red" title="Unable to load providers">
        {normalizeErrorString(outcome)}
      </Alert>
    );
  }

  if (practitioners.length === 0) {
    return <Text>No providers available.</Text>;
  }

  return (
    <>
      {practitioners.map((practitioner) => {
        const name = formatHumanName(practitioner.name?.[0]);
        return (
          <Group key={practitioner.id} justify="space-between">
            <Group>
              <ResourceAvatar value={practitioner} />
              <Text fw={500}>{name}</Text>
            </Group>
            <Button aria-label={`Choose ${name}`} disabled={disabled} onClick={() => onChoose(practitioner)}>
              Choose
            </Button>
          </Group>
        );
      })}
    </>
  );
}
