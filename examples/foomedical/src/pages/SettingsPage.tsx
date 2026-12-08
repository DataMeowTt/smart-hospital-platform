// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import {
  Alert,
  Button,
  Card,
  Container,
  Divider,
  Group,
  Modal,
  PasswordInput,
  SegmentedControl,
  Stack,
  Text,
  Title,
  useMantineColorScheme,
} from '@mantine/core';
import type { MantineColorScheme } from '@mantine/core';
import { showNotification } from '@mantine/notifications';
import { normalizeErrorString } from '@medplum/core';
import { Form, useMedplum } from '@medplum/react';
import { IconCircleCheck } from '@tabler/icons-react';
import type { JSX, ReactNode } from 'react';
import { useState } from 'react';
import type { TextSize } from '../utils/preferences';
import { getTextSize, setTextSize } from '../utils/preferences';

export function SettingsPage(): JSX.Element {
  const { colorScheme, setColorScheme } = useMantineColorScheme();
  const [textSize, setTextSizeState] = useState(getTextSize);
  const [passwordOpened, setPasswordOpened] = useState(false);

  return (
    <Container size={800} py="xl">
      <Title mb="xl">Cài đặt</Title>
      <Card withBorder radius="md" shadow="sm" p="xl">
        <Stack gap="lg">
          <SettingRow title="Giao diện" description="Tự động sẽ theo cài đặt trên thiết bị của bạn.">
            <SegmentedControl
              aria-label="Giao diện"
              value={colorScheme}
              onChange={(value) => setColorScheme(value as MantineColorScheme)}
              data={[
                { value: 'light', label: 'Sáng' },
                { value: 'dark', label: 'Tối' },
                { value: 'auto', label: 'Tự động' },
              ]}
            />
          </SettingRow>
          <Divider />
          <SettingRow title="Cỡ chữ" description="Giúp chữ trong ứng dụng dễ đọc hơn.">
            <SegmentedControl
              aria-label="Cỡ chữ"
              value={textSize}
              onChange={(value) => {
                setTextSize(value as TextSize);
                setTextSizeState(value as TextSize);
              }}
              data={[
                { value: 'normal', label: 'Thường' },
                { value: 'large', label: 'Lớn' },
              ]}
            />
          </SettingRow>
          <Divider />
          <SettingRow title="Mật khẩu" description="Đổi mật khẩu bạn dùng để đăng nhập.">
            <Button variant="default" onClick={() => setPasswordOpened(true)}>
              Đổi mật khẩu
            </Button>
          </SettingRow>
        </Stack>
      </Card>
      <Modal opened={passwordOpened} onClose={() => setPasswordOpened(false)} title="Đổi mật khẩu" centered>
        <ChangePassword onSuccess={() => setPasswordOpened(false)} />
      </Modal>
    </Container>
  );
}

interface SettingRowProps {
  readonly title: string;
  readonly description: string;
  readonly children: ReactNode;
}

function SettingRow({ title, description, children }: SettingRowProps): JSX.Element {
  return (
    <Group justify="space-between">
      <div>
        <Text fw={500}>{title}</Text>
        <Text size="sm" c="dimmed">
          {description}
        </Text>
      </div>
      {children}
    </Group>
  );
}

function ChangePassword({ onSuccess }: { readonly onSuccess: () => void }): JSX.Element {
  const medplum = useMedplum();
  const [error, setError] = useState<string>();

  async function handleSubmit({ oldPassword, newPassword, confirmPassword }: Record<string, string>): Promise<void> {
    if (newPassword !== confirmPassword) {
      setError('Mật khẩu mới không khớp');
      return;
    }
    setError(undefined);
    try {
      await medplum.post('auth/changepassword', { oldPassword, newPassword });
      showNotification({ icon: <IconCircleCheck />, title: 'Thành công', message: 'Đã đổi mật khẩu' });
      onSuccess();
    } catch (err) {
      setError(normalizeErrorString(err));
    }
  }

  return (
    <Form onSubmit={handleSubmit}>
      <Stack>
        {error && <Alert color="red">{error}</Alert>}
        <PasswordInput name="oldPassword" label="Mật khẩu hiện tại" autoComplete="current-password" required />
        <PasswordInput name="newPassword" label="Mật khẩu mới" autoComplete="new-password" required />
        <PasswordInput name="confirmPassword" label="Nhập lại mật khẩu mới" autoComplete="new-password" required />
        <Button type="submit">Lưu mật khẩu</Button>
      </Stack>
    </Form>
  );
}
