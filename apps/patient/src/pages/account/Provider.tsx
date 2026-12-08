// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Alert, Box, Button, Group, Loader, Pagination, Stack, Text, Textarea, TextInput, Title } from '@mantine/core';
import { showNotification } from '@mantine/notifications';
import { formatHumanName, normalizeErrorString } from '@medplum/core';
import type { Practitioner } from '@medplum/fhirtypes';
import { ResourceAvatar, ResourceName, useMedplum, useSearchResources } from '@medplum/react';
import { IconCircleCheck, IconSearch } from '@tabler/icons-react';
import type { JSX } from 'react';
import { useEffect, useState } from 'react';
import { InfoSection } from '../../components/InfoSection';
import { showErrorNotification } from '../../utils/notifications';
import type { PrimaryDoctorStatus } from '../../utils/primaryDoctor';
import { getPrimaryDoctorStatus } from '../../utils/primaryDoctor';

const PAGE_SIZE = 10;

/**
 * Removes case and Vietnamese accents, so that "nguyen" matches "Nguyễn".
 * @param text - The text to normalize.
 * @returns The normalized text.
 */
function normalizeText(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd').replace(/\s+/g, ' ').trim();
}

export function Provider(): JSX.Element {
  const medplum = useMedplum();
  const [status, setStatus] = useState<PrimaryDoctorStatus>();
  const [error, setError] = useState<unknown>();
  const [changing, setChanging] = useState(false);
  const [newDoctor, setNewDoctor] = useState<Practitioner>();
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getPrimaryDoctorStatus(medplum).then(setStatus).catch(setError);
  }, [medplum]);

  async function save(path: string, body: object, message: string): Promise<void> {
    setSaving(true);
    try {
      await medplum.post(path, body);
      // Profile saves the whole patient, so it must not use a cached copy with the old doctor
      medplum.invalidateAll();
      setStatus(await getPrimaryDoctorStatus(medplum));
      stopChanging();
      showNotification({ icon: <IconCircleCheck />, title: 'Thành công', message });
    } catch (err) {
      showErrorNotification(err);
    } finally {
      setSaving(false);
    }
  }

  function stopChanging(): void {
    setChanging(false);
    setNewDoctor(undefined);
    setReason('');
  }

  if (!status) {
    return (
      <Box p="xl">
        {error ? (
          <Alert color="red" title="Không tải được bác sĩ chính">
            {normalizeErrorString(error)}
          </Alert>
        ) : (
          <Loader />
        )}
      </Box>
    );
  }

  const { doctor, request } = status;

  if (!doctor) {
    return (
      <Box p="xl">
        <Title mb="lg">Chọn bác sĩ</Title>
        <InfoSection>
          <Stack>
            <Text c="dimmed">Sau khi chọn, bạn cần gửi yêu cầu và chờ quản trị viên duyệt nếu muốn đổi bác sĩ.</Text>
            <ProviderList
              disabled={saving}
              onChoose={(d) => save('primary-doctor/choose', { doctorId: d.id }, 'Đã chọn bác sĩ chính')}
            />
          </Stack>
        </InfoSection>
      </Box>
    );
  }

  if (changing) {
    return (
      <Box p="xl">
        <Title mb="lg">Yêu cầu đổi bác sĩ chính</Title>
        <InfoSection>
          {newDoctor ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                save(
                  'primary-doctor/requests',
                  { doctorId: newDoctor.id, reason },
                  'Đã gửi yêu cầu, vui lòng chờ quản trị viên duyệt'
                ).catch(console.error);
              }}
            >
              <Stack>
                <Text>
                  Đổi từ <b>{doctor.display}</b> sang <b>{formatHumanName(newDoctor.name?.[0])}</b>
                </Text>
                <Textarea
                  label="Lý do đổi"
                  required
                  autosize
                  minRows={3}
                  maxLength={1000}
                  value={reason}
                  onChange={(e) => setReason(e.currentTarget.value)}
                />
                <Group>
                  <Button type="submit" loading={saving} disabled={!reason.trim()}>
                    Gửi yêu cầu
                  </Button>
                  <Button variant="default" disabled={saving} onClick={() => setNewDoctor(undefined)}>
                    Chọn bác sĩ khác
                  </Button>
                </Group>
              </Stack>
            </form>
          ) : (
            <Stack>
              <ProviderList disabled={false} excludeId={doctor.reference?.split('/')[1]} onChoose={setNewDoctor} />
              <Button variant="default" mr="auto" onClick={stopChanging}>
                Hủy
              </Button>
            </Stack>
          )}
        </InfoSection>
      </Box>
    );
  }

  const pending = request?.status === 'requested';

  return (
    <Box p="xl">
      <Title mb="lg">Bác sĩ của tôi</Title>
      <InfoSection title="Bác sĩ chính">
        <Box p="xl">
          <Stack align="center">
            <ResourceAvatar size={200} radius={100} value={doctor} />
            <Title order={2}>
              <ResourceName value={doctor} />
            </Title>
            {pending && (
              <Alert color="yellow" title="Đang chờ quản trị viên duyệt">
                Yêu cầu đổi sang {request.focus?.display}. Lý do: {request.reasonCode?.text}
              </Alert>
            )}
            {request?.status === 'rejected' && (
              <Alert color="red" title="Yêu cầu gần nhất bị từ chối">
                Yêu cầu đổi sang {request.focus?.display} không được duyệt.
              </Alert>
            )}
            <Button size="lg" disabled={pending} onClick={() => setChanging(true)}>
              Yêu cầu đổi bác sĩ chính
            </Button>
          </Stack>
        </Box>
      </InfoSection>
    </Box>
  );
}

interface ProviderListProps {
  readonly disabled: boolean;
  readonly excludeId?: string;
  readonly onChoose: (practitioner: Practitioner) => void;
}

function ProviderList({ disabled, excludeId, onChoose }: ProviderListProps): JSX.Element {
  const [practitioners, loading, outcome] = useSearchResources('Practitioner', 'active:not=false&_count=1000');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  if (loading || !outcome) {
    return <Loader />;
  }

  if (!practitioners) {
    return (
      <Alert color="red" title="Không tải được danh sách bác sĩ">
        {normalizeErrorString(outcome)}
      </Alert>
    );
  }

  if (practitioners.length === 0) {
    return <Text>Chưa có bác sĩ nào.</Text>;
  }

  const matches = practitioners
    .filter((practitioner) => practitioner.id !== excludeId)
    .map((practitioner) => ({ practitioner, name: formatHumanName(practitioner.name?.[0]) }))
    .filter(({ name }) => normalizeText(name).includes(normalizeText(search)));
  const pageCount = Math.ceil(matches.length / PAGE_SIZE);

  return (
    <>
      <TextInput
        type="search"
        size="md"
        mb="sm"
        aria-label="Tìm bác sĩ theo tên"
        placeholder="Tìm bác sĩ theo tên"
        leftSection={<IconSearch size={18} />}
        value={search}
        onChange={(e) => {
          setSearch(e.currentTarget.value);
          setPage(1);
        }}
      />
      {matches.length === 0 && <Text c="dimmed">Không tìm thấy bác sĩ phù hợp.</Text>}
      {matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map(({ practitioner, name }) => {
        return (
          <Group key={practitioner.id} justify="space-between">
            <Group>
              <ResourceAvatar value={practitioner} />
              <Text fw={500}>{name}</Text>
            </Group>
            <Button aria-label={`Chọn ${name}`} disabled={disabled} onClick={() => onChoose(practitioner)}>
              Chọn
            </Button>
          </Group>
        );
      })}
      {pageCount > 1 && (
        <Pagination
          mx="auto"
          mt="sm"
          total={pageCount}
          value={page}
          onChange={setPage}
          getItemProps={(item) => ({ 'aria-label': `Trang ${item}` })}
          getControlProps={(control) => ({ 'aria-label': control === 'next' ? 'Trang sau' : 'Trang trước' })}
        />
      )}
    </>
  );
}
