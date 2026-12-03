import { BrandWordmark, cn, focusRing } from "@thi360/ui";
import {
  BookOpen,
  BookOpenText,
  FileBadge2,
  Files,
  FileText,
  Mail,
  MapPin,
  Newspaper,
  Phone,
} from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { moitRegistrationUrl, SITE_CONTACT } from "@/lib/contact";
import { coarseTextHitArea } from "@/lib/styles";
import styles from "./public-footer.module.css";

function MoitBadge({ href, label, line1, line2 }: { href: string; label: string; line1: string; line2: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      className={cn("inline-flex items-center rounded-md select-none", focusRing)}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 212 66"
        className="h-12 w-auto"
        aria-hidden
      >
        <rect x="34" y="13" width="174" height="40" rx="6" fill="#0d7cc7" />
        <rect x="36" y="15" width="170" height="36" rx="5" fill="none" stroke="#ffffff" strokeOpacity="0.25" />
        <circle cx="33" cy="33" r="30" fill="#ffffff" />
        <circle cx="33" cy="33" r="24" fill="#0d7cc7" />
        <path
          d="M22 33.5 L29.5 41 L45 24.5"
          fill="none"
          stroke="#ffffff"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <text
          x="122"
          y="30"
          textAnchor="middle"
          fill="#ffffff"
          fontSize="13"
          fontWeight="700"
          fontFamily="sans-serif"
          letterSpacing="0.4"
        >
          {line1}
        </text>
        <text
          x="122"
          y="45"
          textAnchor="middle"
          fill="#d9f0ff"
          fontSize="10.5"
          fontWeight="600"
          fontFamily="sans-serif"
          letterSpacing="0.3"
        >
          {line2}
        </text>
      </svg>
    </a>
  );
}

const categories = [
  ["courses", "/#exams", BookOpenText],
  ["exams", "/#exams", FileText],
  ["news", "/#faq", Newspaper],
  ["books", "/#exams", BookOpen],
  ["documents", "/#exams", Files],
] as const;

const policies = [
  ["terms", "/dieu-khoan-giao-dich-chung"],
  ["privacy", "/chinh-sach-bao-mat-thong-tin"],
  ["shipping", "/dieu-khoan-giao-dich-chung#delivery"],
] as const;

export function PublicFooter({ variant = "default" }: { variant?: "default" | "landing" }) {
  const common = useTranslations("common");
  const t = useTranslations("footer");
  const landing = variant === "landing";
  const moitUrl = moitRegistrationUrl();

  return (
    <footer className={cn(styles.footer, landing && styles.landing)}>
      <div className={cn(styles.wrap, styles.columns)}>
        <div className={styles.company}>
          <Link href="/" className={styles.wordmark}>
            <BrandWordmark alt={common("appName")} className="h-9 [[data-theme='dark']_&]:bg-transparent [[data-theme='dark']_&]:p-0" />
          </Link>
          <h3>{t("company.name")}</h3>
          <ul className={styles.addresses}>
            {(["taxId", "hanoiOffice", "hcmcOffice"] as const).map((key) => {
              const Icon = key === "taxId" ? FileBadge2 : MapPin;
              return <li key={key}>{!landing && <Icon aria-hidden />}{t(`company.${key}`)}</li>;
            })}
          </ul>
          <div className={styles.contacts}>
            <a href={`mailto:${SITE_CONTACT.email}`} className={coarseTextHitArea}>{!landing && <Mail aria-hidden />}{SITE_CONTACT.email}</a>
            <a href={`tel:${SITE_CONTACT.hotlineTel}`} className={coarseTextHitArea}>{!landing && <Phone aria-hidden />}{SITE_CONTACT.hotline}</a>
          </div>
        </div>
        <div>
          <h3>{t("categories.title")}</h3>
          <ul>
            {categories.map(([key, href, Icon]) => (
              <li key={key}><Link href={href}>{!landing && <Icon aria-hidden />}{t(`categories.${key}`)}</Link></li>
            ))}
          </ul>
        </div>
        <div>
          <h3>{t("support.title")}</h3>
          <p>{t("support.subtitle")}</p>
          {(["coursesContactLabel", "booksContactLabel"] as const).map((key) => (
            <p key={key}>{t(`support.${key}`)} <a href={`tel:${SITE_CONTACT.supportPhoneTel}`} className={coarseTextHitArea}>{SITE_CONTACT.supportPhone}</a></p>
          ))}
          <p>{t("support.hoursLabel")} {t("support.hoursValue")}</p>
        </div>
        <div>
          <h3>{t("policies.title")}</h3>
          <ul>
            {policies.map(([key, href]) => <li key={key}><Link href={href}>{t(`policies.${key}`)}</Link></li>)}
          </ul>
          {moitUrl && <MoitBadge href={moitUrl} label={t("moitBadge.ariaLabel")} line1={t("moitBadge.line1")} line2={t("moitBadge.line2")} />}
        </div>
      </div>
      <div className={styles.bottom}>
        <div className={cn(styles.wrap, styles.fine)}>
          <span>{t("bottom.copyright")}</span>
          <div>
            <Link href={policies[0][1]}>{t("bottom.terms")}</Link>
            <Link href={policies[1][1]}>{t("bottom.privacy")}</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
