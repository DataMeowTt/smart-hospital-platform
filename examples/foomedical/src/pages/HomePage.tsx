// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Anchor, Button, Container, Group, Title } from '@mantine/core';
import { formatHumanName } from '@medplum/core';
import type { Patient, Practitioner } from '@medplum/fhirtypes';
import { useMedplumProfile } from '@medplum/react';
import {
  IconArrowRight,
  IconClipboardHeart,
  IconClipboardText,
  IconHeartbeat,
  IconMessageCircle,
  IconPill,
  IconStethoscope,
  IconTestPipe,
  IconUserCircle,
  IconVaccine,
} from '@tabler/icons-react';
import type { JSX } from 'react';
import { Link } from 'react-router';
import HealthVisitImage from '../img/homePage/health-visit.jpg';
import HeroImage from '../img/homePage/hero-hospital.png';
import classes from './HomePage.module.css';

const tasks = [
  {
    icon: IconClipboardText,
    title: 'Thông tin trước khi khám',
    description: 'Điền tiền sử bệnh, dị ứng và các thuốc bạn đang dùng.',
    href: '/patient-intake-questionnaire',
  },
  {
    icon: IconClipboardHeart,
    title: 'Khảo sát đời sống',
    description: 'Trả lời vài câu hỏi về chỗ ở, bữa ăn và việc đi lại.',
    href: '/screening-questionnaire',
  },
  {
    icon: IconStethoscope,
    title: 'Bác sĩ chính',
    description: 'Chọn một bác sĩ hiểu rõ tiền sử và theo dõi bạn lâu dài.',
    href: '/account/provider',
  },
  {
    icon: IconUserCircle,
    title: 'Thông tin cá nhân',
    description: 'Kiểm tra ngày sinh và địa chỉ trong hồ sơ.',
    href: '/account/profile',
  },
];

const records = [
  {
    icon: IconTestPipe,
    title: 'Kết quả xét nghiệm',
    description: 'Xem từng chỉ số và khoảng tham chiếu.',
    href: '/health-record/lab-results',
  },
  {
    icon: IconPill,
    title: 'Đơn thuốc',
    description: 'Xem các thuốc được kê và cách dùng.',
    href: '/health-record/medications',
  },
  {
    icon: IconVaccine,
    title: 'Tiêm chủng',
    description: 'Xem mũi đã tiêm và mũi sắp tới.',
    href: '/health-record/vaccines',
  },
  {
    icon: IconHeartbeat,
    title: 'Chỉ số sức khỏe',
    description: 'Theo dõi huyết áp, nhịp tim và cân nặng.',
    href: '/health-record/vitals',
  },
];

const tips = [
  {
    title: 'Trước buổi khám',
    description: 'Mang theo đơn thuốc đang dùng và kết quả xét nghiệm gần đây.',
  },
  {
    title: 'Trước chuyến đi xa',
    description: 'Hỏi bác sĩ về vắc xin và thuốc cần cho nơi bạn sắp đến.',
  },
];

const heartbeat = 'h90 l10 -14 l10 14 h20 l8 10 l14 -70 l16 84 l10 -24 h22 l14 -18 l14 18 h72';
export const heartbeatLine = `M0 70 ${heartbeat} ${heartbeat} ${heartbeat} ${heartbeat}`;

export function HomePage(): JSX.Element {
  const profile = useMedplumProfile() as Patient | Practitioner;
  const profileName = profile.name ? formatHumanName(profile.name[0]) : '';

  return (
    <div className={classes.page}>
      <div className={classes.progress} aria-hidden />

      <section className={classes.hero}>
        <div className={classes.heroText}>
          <Title className={classes.heroTitle}>
            Chào {profileName},<br /> hôm nay bạn cần gì?
          </Title>
          <Group mt="xl">
            <Button component={Link} to="/get-care" size="lg" radius="xl" color="yellow.5" c="#0b3b36">
              Đặt lịch khám
            </Button>
            <Button
              component={Link}
              to="/Communication"
              size="lg"
              radius="xl"
              variant="white"
              c="#0b3b36"
              leftSection={<IconMessageCircle size={20} />}
            >
              Gửi tin nhắn
            </Button>
          </Group>
          <p className={classes.notice}>
            Nhớ mang theo giấy tờ tùy thân và thẻ bảo hiểm y tế khi đến khám. Trường hợp khẩn cấp, gọi{' '}
            <Anchor href="tel:115" inherit fw={700} c="inherit" underline="always">
              115
            </Anchor>
            .
          </p>
        </div>
        <div className={classes.heroCapsule}>
          <img src={HeroImage} alt="" />
        </div>
      </section>

      <section className={classes.tasks}>
        <Container>
          <Title order={2} className={classes.heading}>
            Việc nên làm
          </Title>
          {tasks.map(({ icon: Icon, title, description, href }) => (
            <Link key={href} to={href} className={classes.bar}>
              <span className={classes.barIcon}>
                <Icon size={32} stroke={1.6} />
              </span>
              <span className={classes.barText}>
                <span className={classes.barTitle}>{title}</span>
                <span>{description}</span>
              </span>
              <IconArrowRight className={classes.arrow} size={32} stroke={1.6} />
            </Link>
          ))}
        </Container>
      </section>

      <section className={classes.records}>
        <div className={classes.pinned}>
          <Title order={2} className={classes.heading}>
            Hồ sơ sức khỏe
          </Title>
          <div className={classes.track}>
            {records.map(({ icon: Icon, title, description, href }) => (
              <Link key={href} to={href} className={classes.record}>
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
        <img src={HealthVisitImage} alt="Đặt lịch khám trên điện thoại" className={classes.bookingImage} />
        <div className={classes.bookingText}>
          <Title order={2} className={classes.heading}>
            Đặt lịch khám trực tuyến
          </Title>
          <p>Xem các khung giờ còn trống và chọn giờ phù hợp với bạn, ngay trên điện thoại.</p>
          <Button component={Link} to="/get-care" size="lg" radius="xl">
            Xem giờ trống
          </Button>
        </div>
      </section>

      <Container className={classes.tips}>
        {tips.map((tip) => (
          <div key={tip.title} className={classes.tip}>
            <span className={classes.barTitle}>{tip.title}</span>
            <span>{tip.description}</span>
          </div>
        ))}
      </Container>
    </div>
  );
}
