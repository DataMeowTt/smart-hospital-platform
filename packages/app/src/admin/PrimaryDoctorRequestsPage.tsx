// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Badge, Button, Group, Table, Text, Title } from '@mantine/core';
import { showNotification } from '@mantine/notifications';
import { forbidden, formatDateTime, normalizeErrorString } from '@medplum/core';
import type { Task } from '@medplum/fhirtypes';
import { Document, Loading, OperationOutcomeAlert, useMedplum } from '@medplum/react';
import type { JSX, ReactNode } from 'react';
import { useState } from 'react';
import {
  canDecidePrimaryDoctorRequests,
  DECIDED_REQUESTS,
  decidePrimaryDoctorRequest,
  PENDING_REQUESTS,
  usePrimaryDoctorRequests,
} from './primaryDoctorRequests';

export function PrimaryDoctorRequestsPage(): JSX.Element {
  const medplum = useMedplum();
  const pending = usePrimaryDoctorRequests(PENDING_REQUESTS);
  const decided = usePrimaryDoctorRequests(DECIDED_REQUESTS);
  const [savingId, setSavingId] = useState<string>();

  async function decide(request: Task, accept: boolean): Promise<void> {
    setSavingId(request.id);
    try {
      await decidePrimaryDoctorRequest(medplum, request.id as string, accept);
      showNotification({ color: 'green', message: accept ? 'Đã chấp nhận yêu cầu' : 'Đã từ chối yêu cầu' });
    } catch (err) {
      showNotification({ color: 'red', message: normalizeErrorString(err), autoClose: false });
    } finally {
      setSavingId(undefined);
    }
  }

  if (!canDecidePrimaryDoctorRequests(medplum)) {
    return <OperationOutcomeAlert outcome={forbidden} />;
  }

  if (!pending || !decided) {
    return <Loading />;
  }

  return (
    <Document width={1100}>
      <Title mb="md">Yêu cầu đổi bác sĩ chính</Title>
      <RequestTable
        requests={pending}
        emptyText="Không có yêu cầu nào đang chờ duyệt."
        firstColumn="Duyệt"
        renderFirstColumn={(request) => (
          <Group gap="xs" wrap="nowrap">
            <Button size="xs" color="green" disabled={!!savingId} onClick={() => decide(request, true)}>
              Chấp nhận
            </Button>
            <Button size="xs" color="red" variant="light" disabled={!!savingId} onClick={() => decide(request, false)}>
              Từ chối
            </Button>
          </Group>
        )}
      />
      <Title order={2} size="h4" mt="xl" mb="md">
        Đã xử lý gần đây
      </Title>
      <RequestTable
        requests={decided}
        emptyText="Chưa có yêu cầu nào được xử lý."
        firstColumn="Kết quả"
        renderFirstColumn={(request) =>
          request.status === 'completed' ? <Badge color="green">Chấp nhận</Badge> : <Badge color="red">Từ chối</Badge>
        }
      />
    </Document>
  );
}

interface RequestTableProps {
  readonly requests: Task[];
  readonly emptyText: string;
  readonly firstColumn: string;
  readonly renderFirstColumn: (request: Task) => ReactNode;
}

function RequestTable({ requests, emptyText, firstColumn, renderFirstColumn }: RequestTableProps): JSX.Element {
  if (requests.length === 0) {
    return <Text c="dimmed">{emptyText}</Text>;
  }
  return (
    <Table.ScrollContainer minWidth={800}>
      <Table>
        <Table.Thead>
          <Table.Tr>
            {/* First, because the notifications cover the right side of the page */}
            <Table.Th>{firstColumn}</Table.Th>
            <Table.Th>Bệnh nhân</Table.Th>
            <Table.Th>Bác sĩ hiện tại</Table.Th>
            <Table.Th>Muốn đổi sang</Table.Th>
            <Table.Th>Lý do</Table.Th>
            <Table.Th>Ngày gửi</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {requests.map((request) => (
            <Table.Tr key={request.id}>
              <Table.Td>{renderFirstColumn(request)}</Table.Td>
              <Table.Td>{request.for?.display}</Table.Td>
              <Table.Td>{request.input?.[0]?.valueReference?.display}</Table.Td>
              <Table.Td>{request.focus?.display}</Table.Td>
              <Table.Td style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                {request.reasonCode?.text}
              </Table.Td>
              <Table.Td>{formatDateTime(request.authoredOn)}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  );
}
