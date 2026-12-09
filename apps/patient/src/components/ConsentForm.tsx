// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Alert, Badge, Button, Checkbox, Group, Paper, Stack, Text } from '@mantine/core';
import { normalizeErrorString } from '@medplum/core';
import type { JSX } from 'react';
import { useState } from 'react';
import type { ConsentChoices, ConsentTermsResponse } from '../utils/consent';

interface ConsentFormProps {
  readonly terms: ConsentTermsResponse;
  readonly submitLabel: string;
  readonly onSubmit: (choices: ConsentChoices) => Promise<void> | void;
}

/**
 * Asks the patient for each purpose separately. Required purposes must be ticked to continue;
 * optional ones start unticked, so agreeing is always an explicit choice.
 * @param props - The component props.
 * @returns The form.
 */
export function ConsentForm(props: ConsentFormProps): JSX.Element {
  const { terms, submitLabel, onSubmit } = props;
  const [choices, setChoices] = useState<ConsentChoices>(() =>
    Object.fromEntries(terms.terms.map((t) => [t.purpose, false]))
  );
  const [error, setError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);
  const missingRequired = terms.terms.some((t) => t.required && !choices[t.purpose]);

  const handleSubmit = async (): Promise<void> => {
    setSubmitting(true);
    setError(undefined);
    try {
      await onSubmit(choices);
    } catch (err) {
      setError(normalizeErrorString(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Stack gap="md">
      {terms.terms.map((t) => (
        <Paper key={t.purpose} withBorder p="md" radius="md">
          <Checkbox
            checked={!!choices[t.purpose]}
            onChange={(event) => {
              const checked = event.currentTarget.checked;
              setChoices((current) => ({ ...current, [t.purpose]: checked }));
            }}
            label={
              <Group gap="xs">
                <Text fw={600}>{t.title}</Text>
                <Badge size="sm" variant="light" color={t.required ? 'red' : 'gray'}>
                  {t.required ? 'Bắt buộc' : 'Không bắt buộc'}
                </Badge>
              </Group>
            }
            description={t.text}
          />
        </Paper>
      ))}
      <Text size="xs" c="dimmed">
        Phiên bản điều khoản: {terms.version}. Lựa chọn của bạn được lưu kèm nội dung điều khoản tại thời điểm đồng ý.
      </Text>
      {error && <Alert color="red">{error}</Alert>}
      <Button onClick={handleSubmit} disabled={missingRequired} loading={submitting} fullWidth>
        {submitLabel}
      </Button>
    </Stack>
  );
}
