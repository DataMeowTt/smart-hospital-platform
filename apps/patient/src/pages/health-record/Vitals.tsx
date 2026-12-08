// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Box } from '@mantine/core';
import { formatDate, formatObservationValue, getReferenceString } from '@medplum/core';
import type { Observation, Patient } from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react';
import { IconHeartbeat } from '@tabler/icons-react';
import type { JSX } from 'react';
import { Link } from 'react-router';
import { PageBanner } from '../../components/PageBanner';
import { measurementsMeta } from './Measurement.data';
import classes from './Vitals.module.css';

const unitNames: Record<string, string> = {
  'mm[Hg]': 'mmHg',
  C: '°C',
  'beats/minute': 'lần/phút',
  'breaths/minute': 'lần/phút',
};

/**
 * Splits a result into its number and its unit, so that the number can be shown large.
 * Blood pressure is written systolic first, when both codes are present.
 * @param obs - The observation.
 * @returns The value and the unit.
 */
function getResult(obs: Observation): { value: string; unit?: string } {
  const component = (code: string): Observation['valueQuantity'] =>
    obs.component?.find((c) => c.code.coding?.[0]?.code === code)?.valueQuantity;
  const systolic = component('8480-6');
  const diastolic = component('8462-4');
  const quantity = obs.valueQuantity ?? systolic;
  if (quantity?.value === undefined || (!obs.valueQuantity && diastolic?.value === undefined)) {
    return { value: formatObservationValue(obs) };
  }
  return {
    value: obs.valueQuantity ? `${quantity.value}` : `${quantity.value}/${diastolic?.value}`,
    unit: quantity.unit && (unitNames[quantity.unit] ?? quantity.unit),
  };
}

export function Vitals(): JSX.Element {
  const medplum = useMedplum();
  const patient = medplum.getProfile() as Patient;
  // Start every search before reading, so that they load together
  const latest = Object.values(measurementsMeta)
    .map(({ id, code, title }) => ({
      id,
      title,
      search: medplum.searchResources(
        'Observation',
        `code=${code}&patient=${getReferenceString(patient)}&_sort=-date&_count=1`
      ),
    }))
    .map(({ id, title, search }) => ({ id, title, obs: search.read().at(0) }));

  return (
    <Box p="xl">
      <PageBanner
        icon={IconHeartbeat}
        title="Chỉ số sức khỏe"
        description="Đây là lần đo mới nhất. Chọn một chỉ số để xem biểu đồ hoặc thêm lần đo."
      />
      <div className={classes.grid}>
        {latest.map(({ id, title, obs }) => {
          const result = obs && getResult(obs);
          return (
            <Link key={id} to={`./${id}`} className={classes.tile}>
              <span className={classes.name}>{title}</span>
              {result ? (
                <span>
                  <span className={classes.value}>{result.value}</span> {result.unit}
                </span>
              ) : (
                <span>Chưa có lần đo</span>
              )}
              <span>{obs && formatDate(obs.effectiveDateTime)}</span>
            </Link>
          );
        })}
      </div>
    </Box>
  );
}
