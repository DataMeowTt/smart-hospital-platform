// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Alert, Badge, Group, Loader, Paper, Stack, Switch, Text, Title } from '@mantine/core';
import { formatDateTime, normalizeErrorString } from '@medplum/core';
import { useMedplum } from '@medplum/react';
import type { JSX } from 'react';
import { useEffect, useState } from 'react';
import type { ConsentStatus, ConsentTermsResponse } from '../../utils/consent';
import { getConsentStatus, getConsentTerms, saveConsent } from '../../utils/consent';

/**
 * Shows what the patient agreed to and lets them change the optional choices at any time.
 * @returns The privacy page.
 */
export function Privacy(): JSX.Element {
  const medplum = useMedplum();
  const [terms, setTerms] = useState<ConsentTermsResponse>();
  const [status, setStatus] = useState<ConsentStatus>();
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([getConsentTerms(medplum), getConsentStatus(medplum)])
      .then(([t, s]) => {
        setTerms(t);
        setStatus(s);
      })
      .catch((err) => setError(normalizeErrorString(err)));
  }, [medplum]);

  if (!terms || !status) {
    return error ? <Alert color="red">{error}</Alert> : <Loader size="sm" />;
  }

  return (
    <Stack gap="md">
      <Title order={2}>Quyền riêng tư</Title>
      <Text size="sm" c="dimmed">
        Các lựa chọn đồng ý xử lý dữ liệu của bạn. Mỗi lần thay đổi đều được lưu lại cùng thời điểm và nội dung điều
        khoản.
      </Text>
      {error && <Alert color="red">{error}</Alert>}
      {terms.terms.map((t) => {
        const decision = status.decisions.find((d) => d.purpose === t.purpose);
        const granted = !!decision?.granted;
        return (
          <Paper key={t.purpose} withBorder p="md" radius="md">
            <Group justify="space-between" align="flex-start" wrap="nowrap">
              <Stack gap={4}>
                <Group gap="xs">
                  <Text fw={600}>{t.title}</Text>
                  <Badge size="sm" variant="light" color={granted ? 'green' : 'gray'}>
                    {granted ? 'Đã đồng ý' : 'Chưa đồng ý'}
                  </Badge>
                </Group>
                <Text size="sm">{t.text}</Text>
                {decision?.dateTime && (
                  <Text size="xs" c="dimmed">
                    Cập nhật lúc {formatDateTime(decision.dateTime)}
                    {decision.version ? ` · điều khoản phiên bản ${decision.version}` : ''}
                  </Text>
                )}
                {t.required && (
                  <Text size="xs" c="dimmed">
                    Mục này cần thiết để sử dụng dịch vụ. Để rút lại, vui lòng liên hệ cơ sở y tế.
                  </Text>
                )}
              </Stack>
              {!t.required && (
                <Switch
                  aria-label={t.title}
                  checked={granted}
                  disabled={saving}
                  onChange={(event) => {
                    const checked = event.currentTarget.checked;
                    setSaving(true);
                    setError(undefined);
                    saveConsent(medplum, terms.version, { [t.purpose]: checked })
                      .then(setStatus)
                      .catch((err) => setError(normalizeErrorString(err)))
                      .finally(() => setSaving(false));
                  }}
                />
              )}
            </Group>
          </Paper>
        );
      })}
    </Stack>
  );
}
