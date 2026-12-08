// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { AppShell, Button, Container, Group, Title } from '@mantine/core';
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
import HeroImage from '../../img/homePage/hero-hospital.png';
import DoctorImage from '../../img/landingPage/doctor.jpg';
import { heartbeatLine } from '../HomePage';
import classes from '../HomePage.module.css';
import { Header } from './Header';
import landingClasses from './index.module.css';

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
      <AppShell.Main className={classes.page}>
        <div className={classes.progress} aria-hidden />

        <section className={classes.hero}>
          <div className={classes.heroText}>
            <Title className={classes.heroTitle}>
              Chăm sóc sức khỏe
              <br /> tận tâm mỗi ngày
            </Title>
            <Group mt="xl">
              <Button component={Link} to="/register" size="lg" radius="xl" color="yellow.5" c="#0b3b36">
                Tạo tài khoản
              </Button>
              <Button component={Link} to="/signin" size="lg" radius="xl" variant="white" c="#0b3b36">
                Đăng nhập
              </Button>
            </Group>
            <p className={classes.notice}>
              Đặt lịch khám, nhắn tin với bác sĩ và xem hồ sơ sức khỏe, tất cả trong một tài khoản.
            </p>
          </div>
          <div className={classes.heroCapsule}>
            <img src={HeroImage} alt="" />
          </div>
        </section>

        <section id="cach-dat-lich" className={`${classes.tasks} ${landingClasses.anchor}`}>
          <Container>
            <Title order={2} className={classes.heading}>
              Đặt lịch trong ba bước
            </Title>
            {steps.map((step, index) => (
              <div key={step.title} className={classes.bar}>
                <span className={`${classes.barIcon} ${landingClasses.number}`}>{index + 1}</span>
                <span className={classes.barText}>
                  <span className={classes.barTitle}>{step.title}</span>
                  <span>{step.description}</span>
                </span>
              </div>
            ))}
          </Container>
        </section>

        <section id="dich-vu" className={`${classes.records} ${landingClasses.services} ${landingClasses.anchor}`}>
          <div className={classes.pinned}>
            <Title order={2} className={classes.heading}>
              Dịch vụ
            </Title>
            <div className={classes.track}>
              {services.map(({ icon: Icon, title, description }) => (
                // These need an account, so visitors go to sign in first
                <Link key={title} to="/signin" className={classes.record}>
                  <span className={classes.recordTitle}>{title}</span>
                  <span>{description}</span>
                  <Icon className={classes.recordIcon} size={150} stroke={1} />
                </Link>
              ))}
            </div>
            <svg className={classes.heartbeat} viewBox="0 0 1200 100" preserveAspectRatio="none" aria-hidden>
              <path d={heartbeatLine} />
              <path d={heartbeatLine} className={classes.heartbeatDone} />
            </svg>
          </div>
        </section>

        <section className={classes.booking}>
          <img src={DoctorImage} alt="Nhân viên y tế trong phòng xét nghiệm" className={classes.bookingImage} />
          <div className={classes.bookingText}>
            <Title order={2} className={classes.heading}>
              Sẵn sàng đặt lịch khám?
            </Title>
            <p>Tạo tài khoản, chọn bác sĩ và giờ khám phù hợp với bạn.</p>
            <Button component={Link} to="/register" size="lg" radius="xl">
              Bắt đầu
            </Button>
          </div>
        </section>
      </AppShell.Main>
      <Footer />
    </AppShell>
  );
}
