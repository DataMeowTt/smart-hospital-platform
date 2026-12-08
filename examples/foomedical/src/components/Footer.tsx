// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { ActionIcon, Container, Group } from '@mantine/core';
import { useMedplumProfile } from '@medplum/react';
import { IconBrandFacebook, IconBrandInstagram, IconBrandTiktok, IconBrandX, IconPhoneCall } from '@tabler/icons-react';
import type { JSX } from 'react';
import { Link } from 'react-router';
import classes from './Footer.module.css';

const linkGroups = [
  {
    title: 'Chăm sóc sức khỏe',
    links: [
      { name: 'Đặt lịch khám', href: '/get-care' },
      { name: 'Kết quả xét nghiệm', href: '/health-record/lab-results' },
      { name: 'Đơn thuốc', href: '/health-record/medications' },
      { name: 'Tiêm chủng', href: '/health-record/vaccines' },
    ],
  },
  {
    title: 'Tài khoản',
    links: [
      { name: 'Bác sĩ của tôi', href: '/account/provider' },
      { name: 'Gói thành viên', href: '/account/membership-and-billing' },
      { name: 'Chia sẻ hồ sơ', href: '/smart-health-links' },
      { name: 'Cài đặt', href: '/settings' },
    ],
  },
];

// Placeholders: replace with the hospital's own pages
const socialLinks = [
  { name: 'Facebook', href: 'https://www.facebook.com/', icon: IconBrandFacebook },
  { name: 'Instagram', href: 'https://www.instagram.com/', icon: IconBrandInstagram },
  { name: 'X (Twitter)', href: 'https://x.com/', icon: IconBrandX },
  { name: 'TikTok', href: 'https://www.tiktok.com/', icon: IconBrandTiktok },
];

export function Footer(): JSX.Element {
  const profile = useMedplumProfile();

  return (
    <footer className={classes.footer}>
      <Container className={classes.inner}>
        <div className={classes.brand}>
          <div className={classes.brandName}>Foo Medical</div>
          <p className={classes.description}>
            Đặt lịch khám, xem hồ sơ sức khỏe và trao đổi với bác sĩ ở cùng một nơi.
          </p>
          <Group gap="sm">
            {socialLinks.map(({ name, href, icon: Icon }) => (
              <ActionIcon
                key={name}
                component="a"
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={name}
                title={name}
                size={40}
                radius="xl"
                className={classes.social}
              >
                <Icon size={20} stroke={1.75} />
              </ActionIcon>
            ))}
          </Group>
        </div>
        {linkGroups.map((group) => (
          <nav key={group.title} aria-label={group.title}>
            <div className={classes.groupTitle}>{group.title}</div>
            {group.links.map((link) => (
              // These pages need an account, so visitors go to sign in first
              <Link key={link.href} to={profile ? link.href : '/signin'} className={classes.link}>
                {link.name}
              </Link>
            ))}
          </nav>
        ))}
        <div>
          <div className={classes.groupTitle}>Trường hợp khẩn cấp</div>
          <a href="tel:115" className={classes.emergency}>
            <IconPhoneCall size={22} />
            Gọi 115
          </a>
        </div>
      </Container>
      <Container className={classes.copyright}>
        &copy; {new Date().getFullYear()} Foo Medical. Bảo lưu mọi quyền.
      </Container>
    </footer>
  );
}
