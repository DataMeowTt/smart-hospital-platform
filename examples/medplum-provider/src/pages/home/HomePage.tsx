// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Button, Card, Container, Group, SimpleGrid, Text, ThemeIcon, Title } from '@mantine/core';
import {
  IconBriefcase,
  IconCalendarEvent,
  IconClipboardCheck,
  IconHeartbeat,
  IconMail,
  IconReportMedical,
  IconStethoscope,
  IconUsers,
} from '@tabler/icons-react';
import type { JSX } from 'react';
import { Link } from 'react-router';
import classes from './HomePage.module.css';

const PATIENTS_URL = '/Patient?_count=20&_fields=name,email,gender&_sort=-_lastUpdated';

const features = [
  {
    icon: IconUsers,
    title: 'Hồ sơ bệnh nhân',
    description: 'Tìm bệnh nhân và xem bệnh sử, dị ứng, thuốc đang dùng trong một hồ sơ.',
  },
  {
    icon: IconCalendarEvent,
    title: 'Lịch khám',
    description: 'Theo dõi lịch làm việc và các cuộc hẹn của bác sĩ.',
  },
  {
    icon: IconReportMedical,
    title: 'Khám và chỉ định',
    description: 'Ghi lại lượt khám, chỉ định xét nghiệm và xem kết quả.',
  },
  {
    icon: IconMail,
    title: 'Tin nhắn',
    description: 'Trao đổi với bệnh nhân và lưu lại toàn bộ nội dung.',
  },
  {
    icon: IconClipboardCheck,
    title: 'Công việc',
    description: 'Giao việc, theo dõi tiến độ và biết việc nào cần làm tiếp.',
  },
];

const audiences = [
  {
    icon: IconStethoscope,
    title: 'Bác sĩ',
    description: 'Xem hồ sơ trước khi khám, ghi kết quả và theo dõi điều trị.',
  },
  {
    icon: IconHeartbeat,
    title: 'Điều dưỡng',
    description: 'Cập nhật thông tin sức khỏe và thực hiện các việc được giao.',
  },
  {
    icon: IconCalendarEvent,
    title: 'Lễ tân',
    description: 'Tiếp nhận bệnh nhân mới và sắp xếp lịch hẹn.',
  },
  {
    icon: IconBriefcase,
    title: 'Quản lý phòng khám',
    description: 'Nắm lịch làm việc và tiến độ công việc của cả nhóm.',
  },
];

export function HomePage(): JSX.Element {
  return (
    <div className={classes.page}>
      <section className={classes.hero}>
        <Container size="lg" className={classes.heroContent}>
          <Title className={classes.heroTitle}>Quản lý khám chữa bệnh ở cùng một nơi</Title>
          <Text className={classes.heroText}>
            Trang làm việc dành cho nhân viên y tế: từ tiếp nhận, đặt lịch, khám bệnh đến theo dõi sau khám.
          </Text>
          <Group mt="xl">
            <Button component={Link} to={PATIENTS_URL} size="md">
              Xem bệnh nhân
            </Button>
            <Button component={Link} to="/Calendar/Schedule" size="md" variant="white">
              Mở lịch khám
            </Button>
          </Group>
        </Container>
      </section>

      <Container size="lg" py={56}>
        <Title order={2} mb="lg">
          Bạn có thể làm gì ở đây?
        </Title>
        <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }}>
          {features.map(({ icon: Icon, title, description }) => (
            <Card key={title} withBorder radius="md" p="lg">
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
      </Container>

      <section className={classes.audience}>
        <Container size="lg" py={56}>
          <Title order={2} mb="lg">
            Dành cho ai?
          </Title>
          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xl">
            {audiences.map(({ icon: Icon, title, description }) => (
              <Group key={title} wrap="nowrap" align="flex-start">
                <ThemeIcon variant="light" size="xl" radius="xl">
                  <Icon size={22} />
                </ThemeIcon>
                <div>
                  <Text fw={600} size="lg">
                    {title}
                  </Text>
                  <Text c="dimmed">{description}</Text>
                </div>
              </Group>
            ))}
          </SimpleGrid>
          <Text c="dimmed" mt="xl">
            Bệnh nhân không dùng trang này. Họ xem hồ sơ, chọn bác sĩ và đặt lịch trên cổng Foo Medical.
          </Text>
        </Container>
      </section>
    </div>
  );
}
