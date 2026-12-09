// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Button, Card, Container, Group, SimpleGrid, Text, ThemeIcon, Title } from '@mantine/core';
import type { ResourceType } from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react';
import {
  IconCalendarEvent,
  IconClipboardCheck,
  IconClock,
  IconId,
  IconPill,
  IconReportMedical,
  IconStethoscope,
  IconUserCheck,
  IconUsers,
} from '@tabler/icons-react';
import type { JSX } from 'react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { PRIMARY_DOCTOR_REQUESTS_PATH } from '../admin/primaryDoctorRequests';
import classes from './AdminHomePage.module.css';
import { BookingDashboard } from './BookingDashboard';

const stats: { label: string; resourceType: ResourceType; query: Record<string, string>; href: string }[] = [
  { label: 'Bệnh nhân', resourceType: 'Patient', query: {}, href: '/Patient' },
  { label: 'Bác sĩ', resourceType: 'Practitioner', query: {}, href: '/Practitioner' },
  {
    label: 'Lịch hẹn sắp tới',
    resourceType: 'Appointment',
    query: { status: 'proposed,pending,booked' },
    href: '/Appointment',
  },
  {
    label: 'Yêu cầu chờ duyệt',
    resourceType: 'Task',
    query: { code: 'https://foomedical.example.com/primary-doctor|change-request', status: 'requested' },
    href: PRIMARY_DOCTOR_REQUESTS_PATH,
  },
];

const features = [
  {
    icon: IconUsers,
    title: 'Bệnh nhân',
    description: 'Xem và cập nhật hồ sơ, bệnh sử, kết quả của từng bệnh nhân.',
    href: '/Patient',
  },
  {
    icon: IconStethoscope,
    title: 'Bác sĩ',
    description: 'Quản lý thông tin bác sĩ mà bệnh nhân có thể chọn làm bác sĩ chính.',
    href: '/Practitioner',
  },
  {
    icon: IconUserCheck,
    title: 'Yêu cầu đổi bác sĩ',
    description: 'Duyệt hoặc từ chối yêu cầu đổi bác sĩ chính của bệnh nhân.',
    href: PRIMARY_DOCTOR_REQUESTS_PATH,
  },
  {
    icon: IconCalendarEvent,
    title: 'Lịch hẹn',
    description: 'Theo dõi các lịch hẹn bệnh nhân đã đặt với bác sĩ.',
    href: '/Appointment',
  },
  {
    icon: IconClock,
    title: 'Lịch làm việc',
    description: 'Xem lịch làm việc mà bệnh nhân dùng để chọn giờ khám.',
    href: '/Schedule',
  },
  {
    icon: IconClipboardCheck,
    title: 'Công việc',
    description: 'Các việc cần xử lý, như xác nhận lịch hẹn.',
    href: '/Task',
  },
  {
    icon: IconReportMedical,
    title: 'Kết quả xét nghiệm',
    description: 'Kết quả bệnh nhân xem trong hồ sơ sức khỏe.',
    href: '/DiagnosticReport',
  },
  {
    icon: IconPill,
    title: 'Đơn thuốc',
    description: 'Thuốc đã kê cho bệnh nhân.',
    href: '/MedicationRequest',
  },
  {
    icon: IconId,
    title: 'Tài khoản',
    description: 'Mời bác sĩ, bệnh nhân và quản lý quyền đăng nhập.',
    href: '/admin/users',
  },
];

export function AdminHomePage(): JSX.Element {
  const medplum = useMedplum();
  const [counts, setCounts] = useState<(number | undefined)[]>([]);

  useEffect(() => {
    Promise.all(
      stats.map((stat) =>
        medplum
          .search(stat.resourceType, { ...stat.query, _summary: 'count' })
          .then((bundle) => bundle.total)
          .catch(() => undefined)
      )
    )
      .then(setCounts)
      .catch(console.error);
  }, [medplum]);

  return (
    <div className={classes.page}>
      <section className={classes.hero}>
        <Container size="lg" className={classes.heroContent}>
          <Title className={classes.heroTitle}>Trang quản trị bệnh viện</Title>
          <Text className={classes.heroText}>
            Nơi quản trị viên theo dõi bệnh nhân, bác sĩ, lịch hẹn và duyệt các yêu cầu từ trang bệnh nhân.
          </Text>
          <Group mt="xl">
            <Button component={Link} to={PRIMARY_DOCTOR_REQUESTS_PATH} size="md">
              Duyệt yêu cầu
            </Button>
            <Button component={Link} to="/Patient" size="md" variant="white">
              Xem bệnh nhân
            </Button>
          </Group>
        </Container>
      </section>

      <Container size="lg" pt={40}>
        <SimpleGrid cols={{ base: 2, md: 4 }}>
          {stats.map((stat, index) => (
            <Card key={stat.label} component={Link} to={stat.href} withBorder radius="md" p="lg">
              <Text c="dimmed" size="sm">
                {stat.label}
              </Text>
              <Text fw={700} size="xl" mt={4}>
                {counts[index] ?? '—'}
              </Text>
            </Card>
          ))}
        </SimpleGrid>
      </Container>

      <Container size="lg" pt={40}>
        <BookingDashboard />
      </Container>

      <Container size="lg" py={48}>
        <Title order={2} mb="lg">
          Bạn có thể làm gì ở đây?
        </Title>
        <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }}>
          {features.map(({ icon: Icon, title, description, href }) => (
            <Card key={title} component={Link} to={href} withBorder radius="md" p="lg">
              <ThemeIcon variant="light" size="xl" radius="md" mb="md">
                <Icon size={22} />
              </ThemeIcon>
              <Text fw={600} size="lg">
                {title}
              </Text>
              <Text c="dimmed" mt={4}>
                {description}
              </Text>
            </Card>
          ))}
        </SimpleGrid>
        <Text c="dimmed" mt="xl">
          Bác sĩ làm việc trên trang bác sĩ, bệnh nhân dùng cổng bệnh nhân. Trang này chỉ dành cho quản trị viên.
        </Text>
      </Container>
    </div>
  );
}
