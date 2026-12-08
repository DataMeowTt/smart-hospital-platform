// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { AppShell, Button, Card, Container, Group, SimpleGrid, Text, ThemeIcon, Title } from '@mantine/core';
import {
  IconCalendarEvent,
  IconHeartbeat,
  IconMessageCircle,
  IconPill,
  IconTestPipe,
  IconVaccine,
} from '@tabler/icons-react';
import type { JSX } from 'react';
import { Link } from 'react-router';
import { Footer } from '../../components/Footer';
import DoctorImage from '../../img/landingPage/doctor.jpg';
import LabImage from '../../img/landingPage/laboratory.jpg';
import { Header } from './Header';
import classes from './index.module.css';

const services = [
  {
    icon: IconCalendarEvent,
    title: 'Đặt lịch khám',
    description: 'Xem giờ còn trống và chọn lịch phù hợp với bạn.',
  },
  {
    icon: IconMessageCircle,
    title: 'Nhắn tin tư vấn',
    description: 'Gửi câu hỏi cho đội ngũ chăm sóc và xem lại cuộc trao đổi khi cần.',
  },
  {
    icon: IconTestPipe,
    title: 'Kết quả xét nghiệm',
    description: 'Xem kết quả ngay trong tài khoản của bạn.',
  },
  {
    icon: IconPill,
    title: 'Đơn thuốc',
    description: 'Xem lại các thuốc đã được kê và cách dùng.',
  },
  {
    icon: IconVaccine,
    title: 'Tiêm chủng',
    description: 'Theo dõi các mũi đã tiêm và mũi sắp tới.',
  },
  {
    icon: IconHeartbeat,
    title: 'Chỉ số sức khỏe',
    description: 'Ghi lại huyết áp, nhịp tim, cân nặng và xem thay đổi qua biểu đồ.',
  },
];

const steps = [
  { title: 'Tạo tài khoản', description: 'Chỉ cần họ tên, email và mật khẩu.' },
  { title: 'Chọn giờ khám', description: 'Chọn ngày, rồi chọn một khung giờ còn trống.' },
  { title: 'Đến khám', description: 'Mang theo giấy tờ tùy thân và thẻ bảo hiểm y tế.' },
];

export function LandingPage(): JSX.Element {
  return (
    <AppShell header={{ height: 80 }}>
      <Header />
      <AppShell.Main className={classes.main}>
        <Container className={classes.section}>
          <div className={classes.split}>
            <div>
              <Title className={classes.title}>
                Chăm sóc sức khỏe <span className={classes.highlight}>tận tâm mỗi ngày</span>
              </Title>
              <Text size="xl" c="dimmed" mt="lg">
                Đặt lịch khám, nhắn tin với đội ngũ chăm sóc và xem hồ sơ sức khỏe, tất cả trong một tài khoản.
              </Text>
              <Group mt="xl">
                <Button component={Link} to="/register" radius="xl" size="lg">
                  Tạo tài khoản
                </Button>
                <Button component="a" href="#dich-vu" variant="default" radius="xl" size="lg">
                  Xem dịch vụ
                </Button>
              </Group>
            </div>
            <img className={classes.image} src={DoctorImage} alt="Nhân viên y tế trong phòng xét nghiệm" />
          </div>
        </Container>
        <Container id="dich-vu" className={classes.section}>
          <Title order={2} className={classes.sectionTitle}>
            Dịch vụ
          </Title>
          <SimpleGrid cols={{ base: 1, xs: 2, md: 3 }} spacing="lg">
            {services.map(({ icon: Icon, title, description }) => (
              <Card key={title} withBorder radius="lg" p="xl">
                <ThemeIcon variant="light" size={48} radius="md">
                  <Icon size={26} />
                </ThemeIcon>
                <Text size="xl" fw={600} mt="md">
                  {title}
                </Text>
                <Text size="lg" c="dimmed" mt={4}>
                  {description}
                </Text>
              </Card>
            ))}
          </SimpleGrid>
        </Container>
        <Container id="cach-dat-lich" className={classes.section}>
          <div className={classes.split}>
            <img className={classes.image} src={LabImage} alt="Phòng xét nghiệm" />
            <div>
              <Title order={2} className={classes.sectionTitle}>
                Đặt lịch trong ba bước
              </Title>
              {steps.map((step, index) => (
                <Group key={step.title} wrap="nowrap" align="flex-start" mb="lg">
                  <ThemeIcon size={40} radius="xl" fz="lg" fw={600}>
                    {index + 1}
                  </ThemeIcon>
                  <div>
                    <Text size="xl" fw={600}>
                      {step.title}
                    </Text>
                    <Text size="lg" c="dimmed">
                      {step.description}
                    </Text>
                  </div>
                </Group>
              ))}
              <Button component={Link} to="/register" radius="xl" size="lg">
                Bắt đầu
              </Button>
            </div>
          </div>
        </Container>
      </AppShell.Main>
      <Footer />
    </AppShell>
  );
}
