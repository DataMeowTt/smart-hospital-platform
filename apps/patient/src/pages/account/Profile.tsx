// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Box, Button, LoadingOverlay, NativeSelect, Stack, TextInput, Title } from '@mantine/core';
import { showNotification } from '@mantine/notifications';
import { formatFamilyName, formatGivenName, formatHumanName, normalizeErrorString } from '@medplum/core';
import type { HumanName, Patient } from '@medplum/fhirtypes';
import { Form, ResourceAvatar, useMedplum } from '@medplum/react';
import { IconCircleCheck, IconCircleOff } from '@tabler/icons-react';
import type { JSX } from 'react';
import { useState } from 'react';
import { AddressFields } from '../../components/AddressFields';
import { InfoSection } from '../../components/InfoSection';

export function Profile(): JSX.Element | null {
  const medplum = useMedplum();
  // getProfile() is not refreshed after edits, so read the current patient to avoid saving over newer data
  const [profile, setProfile] = useState(() =>
    medplum.readResource('Patient', medplum.getProfile()?.id as string).read()
  );
  const [loading, setLoading] = useState(false);
  const [address, setAddress] = useState(profile.address?.[0] || {});

  async function handleProfileEdit(formData: Record<string, string>): Promise<void> {
    setLoading(true);
    const newProfile: Patient = {
      ...profile,
      name: [
        {
          use: 'official',
          given: [formData.givenName],
          family: formData.familyName,
        },
      ],
      birthDate: formData.birthDate,
      gender: formData.gender as Patient['gender'],
      address: Object.values(address).some(Boolean) ? [address] : undefined,
    };
    const updatedProfile = await medplum
      .updateResource(newProfile)
      .then((profile) => {
        showNotification({
          icon: <IconCircleCheck />,
          title: 'Thành công',
          message: 'Đã lưu thông tin',
        });
        window.scrollTo(0, 0);
        return profile;
      })
      .catch((err) => {
        showNotification({
          color: 'red',
          icon: <IconCircleOff />,
          title: 'Lỗi',
          message: normalizeErrorString(err),
        });
      });
    if (updatedProfile) {
      setProfile(updatedProfile);
    }
    setLoading(false);
  }

  return (
    <Box p="xl" pos="relative">
      <LoadingOverlay visible={loading} />
      <Form onSubmit={handleProfileEdit}>
        <Stack align="center">
          <ResourceAvatar size={200} radius={100} value={profile} />
          <Title order={2}>{formatHumanName(profile.name?.[0])}</Title>
          <InfoSection title="Thông tin cá nhân">
            <Box p="xl">
              <Stack>
                <TextInput
                  label="Tên"
                  name="givenName"
                  defaultValue={formatGivenName(profile.name?.[0] as HumanName)}
                />
                <TextInput
                  label="Họ"
                  name="familyName"
                  defaultValue={formatFamilyName(profile.name?.[0] as HumanName)}
                />
                <NativeSelect
                  label="Giới tính"
                  name="gender"
                  defaultValue={profile.gender}
                  data={[
                    { value: '', label: 'Chọn' },
                    { value: 'female', label: 'Nữ' },
                    { value: 'male', label: 'Nam' },
                    { value: 'other', label: 'Khác' },
                    { value: 'unknown', label: 'Không rõ' },
                  ]}
                />
                <TextInput label="Ngày sinh" name="birthDate" type="date" defaultValue={profile.birthDate} />
                <Button type="submit" mr="auto">
                  Lưu
                </Button>
              </Stack>
            </Box>
          </InfoSection>
          <InfoSection title="Thông tin liên hệ">
            <Box p="xl">
              <Stack>
                <TextInput
                  label="Email"
                  name="email"
                  defaultValue={profile.telecom?.find((t) => t.system === 'email')?.value}
                  disabled
                />
                <AddressFields value={address} onChange={setAddress} />
                <Button type="submit" mr="auto">
                  Lưu
                </Button>
              </Stack>
            </Box>
          </InfoSection>
        </Stack>
      </Form>
    </Box>
  );
}
