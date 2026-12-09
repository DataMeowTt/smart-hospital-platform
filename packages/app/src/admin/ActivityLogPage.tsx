// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Badge, Button, Group, SegmentedControl, Stack, Table, Text, Title } from '@mantine/core';
import { normalizeErrorString } from '@medplum/core';
import { Document, Loading, useMedplum } from '@medplum/react';
import type { JSX } from 'react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';

export const ACTIVITY_LOG_PATH = '/admin/activity';

type Kind = 'approve' | 'cancel' | 'edit' | 'create' | 'other';

interface Entry {
  id: string;
  time: string;
  kind: Kind;
  actor: string;
  text: string;
  resource: string;
}

const KINDS: Record<Kind, { label: string; color: string }> = {
  approve: { label: 'Duyệt', color: 'green' },
  cancel: { label: 'Hủy', color: 'red' },
  edit: { label: 'Sửa', color: 'orange' },
  create: { label: 'Tạo mới', color: 'blue' },
  other: { label: 'Khác', color: 'gray' },
};

const FILTERS = [
  { value: '', label: 'Tất cả' },
  { value: 'approve', label: 'Duyệt' },
  { value: 'cancel', label: 'Hủy' },
  { value: 'edit', label: 'Sửa' },
  { value: 'create', label: 'Tạo mới' },
];

const PAGE = 50;

function formatTime(time: string): string {
  return new Date(time).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

/**
 * Who approved, cancelled or edited what, and when, told in Vietnamese.
 * @returns The page.
 */
export function ActivityLogPage(): JSX.Element {
  const medplum = useMedplum();
  const [kind, setKind] = useState('');
  const [entries, setEntries] = useState<Entry[]>();
  const [next, setNext] = useState<string>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>();

  const load = useCallback(
    async (before: string | undefined, append: boolean) => {
      setLoading(true);
      setError(undefined);
      try {
        const params = new URLSearchParams({ limit: String(PAGE), ...(kind && { kind }), ...(before && { before }) });
        const page = await medplum.get<{ entries: Entry[]; next?: string }>(`reports/activity?${params}`, {
          cache: 'reload',
        });
        setEntries((old) => (append ? [...(old ?? []), ...page.entries] : page.entries));
        setNext(page.next);
      } catch (err) {
        setError(err);
      } finally {
        setLoading(false);
      }
    },
    [medplum, kind]
  );

  useEffect(() => {
    load(undefined, false).catch(console.error);
  }, [load]);

  return (
    <Document>
      <Stack gap="lg">
        <Group justify="space-between" align="end">
          <div>
            <Title order={2}>Nhật ký thao tác</Title>
            <Text c="dimmed" size="sm">
              Ai đã duyệt, hủy, sửa hồ sơ, và lúc nào.
            </Text>
          </div>
          <SegmentedControl data={FILTERS} value={kind} onChange={setKind} />
        </Group>

        {!!error && <Text c="red">{normalizeErrorString(error)}</Text>}
        {!entries && !error && <Loading />}
        {entries && (
          <Table striped highlightOnHover>
            <Table.Thead>
              <Table.Tr>
                <Table.Th w={150}>Thời gian</Table.Th>
                <Table.Th w={90}>Loại</Table.Th>
                <Table.Th>Nội dung</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {entries.map((e) => (
                <Table.Tr key={e.id}>
                  <Table.Td>
                    <Text size="sm">{formatTime(e.time)}</Text>
                  </Table.Td>
                  <Table.Td>
                    <Badge color={KINDS[e.kind].color} variant="light">
                      {KINDS[e.kind].label}
                    </Badge>
                  </Table.Td>
                  <Table.Td>
                    <Text size="sm">
                      <b>{e.actor}</b> {e.text}.{' '}
                      <Text component={Link} to={`/${e.resource}`} size="sm" c="blue">
                        Xem
                      </Text>
                    </Text>
                  </Table.Td>
                </Table.Tr>
              ))}
              {entries.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={3}>
                    <Text c="dimmed">Chưa có thao tác nào.</Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        )}
        {next && entries && (
          <Group justify="center">
            <Button variant="default" loading={loading} onClick={() => load(next, true)}>
              Xem thêm
            </Button>
          </Group>
        )}
      </Stack>
    </Document>
  );
}
