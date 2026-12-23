import { expect, test } from '../fixtures/appFixture';
import { AiTriagePage } from '../pages/AiTriagePage';
import { AnalyticsPage } from '../pages/AnalyticsPage';
import { EvidenceIdpPage } from '../pages/EvidenceIdpPage';
import { FileDisputePage } from '../pages/FileDisputePage';
import { SidebarPage } from '../pages/SidebarPage';

interface ViewportProfile {
  readonly label: string;
  readonly width: number;
  readonly height: number;
  readonly minSidebarWidth: number;
  readonly minRootFontPx: number;
}

const VIEWPORTS: readonly ViewportProfile[] = [
  { label: 'Laptop', width: 1280, height: 800, minSidebarWidth: 250, minRootFontPx: 15 },
  { label: 'Full HD', width: 1920, height: 1080, minSidebarWidth: 280, minRootFontPx: 16 },
  { label: '2K QHD', width: 2560, height: 1440, minSidebarWidth: 315, minRootFontPx: 17 },
  { label: 'WQXGA 2560x1600', width: 2560, height: 1600, minSidebarWidth: 315, minRootFontPx: 17 },
  { label: '4K UHD', width: 3840, height: 2160, minSidebarWidth: 365, minRootFontPx: 19 },
];

interface RgbColor {
  readonly r: number;
  readonly g: number;
  readonly b: number;
  readonly a: number;
}

function parseRgb(value: string): RgbColor | null {
  const match = /rgba?\(\s*([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\s*\)/.exec(value);
  if (match === null || match[1] === undefined || match[2] === undefined || match[3] === undefined) {
    return null;
  }
  return {
    r: Number.parseFloat(match[1]),
    g: Number.parseFloat(match[2]),
    b: Number.parseFloat(match[3]),
    a: match[4] !== undefined ? Number.parseFloat(match[4]) : 1,
  };
}

function relativeLuminance(rgb: RgbColor): number {
  const toLinear = (channel: number): number => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLinear(rgb.r) + 0.7152 * toLinear(rgb.g) + 0.0722 * toLinear(rgb.b);
}

function contrastRatio(fg: RgbColor, bg: RgbColor): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function blendOnBackground(fg: RgbColor, bg: RgbColor): RgbColor {
  const alpha = Math.max(0, Math.min(1, fg.a));
  return {
    r: fg.r * alpha + bg.r * (1 - alpha),
    g: fg.g * alpha + bg.g * (1 - alpha),
    b: fg.b * alpha + bg.b * (1 - alpha),
    a: 1,
  };
}

test.describe('Responsive Layouts Across Laptop, Full HD, 2K, and 4K Viewports', () => {
  for (const vp of VIEWPORTS) {
    test(`fills viewport cleanly without horizontal overflow at ${vp.label} (${String(vp.width)}x${String(vp.height)})`, async ({
      appPage,
    }) => {
      await appPage.setViewportSize({ width: vp.width, height: vp.height });
      const sidebar = new SidebarPage(appPage);

      const checks = [
        { section: 'Queue', nav: null },
        { section: 'File Dispute', nav: /File Dispute/i },
        { section: 'Evidence IDP', nav: /Evidence IDP/i },
        { section: 'Policy Rulebook', nav: /Policy Rulebook/i },
        { section: 'AI Triage & Copilot', nav: /AI Triage & Copilot/i },
      ] as const;

      for (const item of checks) {
        if (item.nav !== null) {
          await sidebar.navigateTo(item.nav);
        }

        const metrics = await appPage.evaluate(() => {
          const doc = document.documentElement;
          const main = document.querySelector('main.diq-main');
          const aside = document.querySelector('aside.diq-sidebar');
          const rootFontPx = Number.parseFloat(window.getComputedStyle(doc).fontSize);
          return {
            innerWidth: window.innerWidth,
            scrollWidth: doc.scrollWidth,
            mainRight: main ? main.getBoundingClientRect().right : 0,
            asideWidth: aside ? aside.getBoundingClientRect().width : 0,
            rootFontPx,
          };
        });

        expect(
          metrics.scrollWidth,
          `${vp.label} / ${item.section} horizontal overflow`,
        ).toBeLessThanOrEqual(metrics.innerWidth);
        expect(
          metrics.mainRight,
          `${vp.label} / ${item.section} <main> should fill full width`,
        ).toBeGreaterThanOrEqual(vp.width - 4);
        expect(metrics.asideWidth).toBeGreaterThanOrEqual(vp.minSidebarWidth);
        expect(metrics.rootFontPx).toBeGreaterThanOrEqual(vp.minRootFontPx);
      }

      await sidebar.navigateTo(/Triage Queue/i);
      await expect(appPage.getByRole('button', { name: /Load More/i })).toHaveCount(0);
      const queueLayout = await appPage.evaluate(() => {
        const scroll = document.querySelector('.diq-table-scroll');
        const tableCard = document.querySelector('.diq-table-card');
        const footer = document.querySelector('.diq-queue-footer');
        const gapToFooter =
          tableCard && footer
            ? footer.getBoundingClientRect().top - tableCard.getBoundingClientRect().bottom
            : 999;
        return {
          overflowY: scroll ? window.getComputedStyle(scroll).overflowY : '',
          footerPosition: footer ? window.getComputedStyle(footer).position : '',
          gapToFooter,
        };
      });
      expect(queueLayout.overflowY).toBe('auto');
      expect(queueLayout.footerPosition).toBe('sticky');
      expect(queueLayout.gapToFooter).toBeLessThanOrEqual(32);

      await sidebar.navigateTo(/File Dispute/i);
      const textareaStyle = await appPage.evaluate(() => {
        const ta = document.querySelector('textarea');
        const form = ta?.closest('form');
        const taStyle = ta ? window.getComputedStyle(ta) : null;
        return {
          resize: taStyle?.resize ?? '',
          taWidth: ta ? ta.getBoundingClientRect().width : 0,
          formWidth: form ? form.getBoundingClientRect().width : 0,
        };
      });
      expect(textareaStyle.resize).toBe('vertical');
      expect(textareaStyle.taWidth).toBeLessThanOrEqual(textareaStyle.formWidth);
    });
  }

  test('supports collapsible mobile sidebar drawer without horizontal overflow at 390x844', async ({
    appPage,
  }) => {
    await appPage.setViewportSize({ width: 390, height: 844 });
    const sidebar = new SidebarPage(appPage);

    await expect(sidebar.drawerToggle).toBeVisible();
    await expect(sidebar.drawerToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(sidebar.aside).toHaveAttribute('data-drawer-open', 'false');
    await expect(sidebar.nav).toBeHidden();

    const mobileQueueMetrics = await appPage.evaluate(() => {
      const footer = document.querySelector('.diq-queue-footer');
      const kpiGrid = document.querySelector('.diq-kpi-grid');
      const kpiCols = kpiGrid
        ? getComputedStyle(kpiGrid).gridTemplateColumns.split(' ').filter(Boolean).length
        : 0;
      return {
        innerWidth: window.innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
        footerPosition: footer ? getComputedStyle(footer).position : '',
        kpiCols,
      };
    });
    expect(mobileQueueMetrics.scrollWidth).toBeLessThanOrEqual(mobileQueueMetrics.innerWidth);
    expect(mobileQueueMetrics.footerPosition).toBe('static');
    expect(mobileQueueMetrics.kpiCols).toBe(2);

    await sidebar.drawerToggle.click();
    await expect(sidebar.drawerToggle).toHaveAttribute('aria-expanded', 'true');
    await expect(sidebar.aside).toHaveAttribute('data-drawer-open', 'true');
    await expect(sidebar.nav).toBeVisible();

    const mobileDrawerOverflow = await appPage.evaluate(() => ({
      innerWidth: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
    }));
    expect(mobileDrawerOverflow.scrollWidth).toBeLessThanOrEqual(mobileDrawerOverflow.innerWidth);

    const sections = [
      /File Dispute/i,
      /Evidence IDP/i,
      /Events & DLQ/i,
      /AI Triage & Copilot/i,
      /Analytics & Recovery/i,
      /Policy Rulebook/i,
      /Triage Queue/i,
    ] as const;

    for (const navLabel of sections) {
      await sidebar.navigateTo(navLabel);
      await expect(sidebar.drawerToggle).toHaveAttribute('aria-expanded', 'false');
      await expect(sidebar.aside).toHaveAttribute('data-drawer-open', 'false');

      const overflow = await appPage.evaluate(() => ({
        innerWidth: window.innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
      }));
      expect(
        overflow.scrollWidth,
        `Mobile 390x844 horizontal overflow on ${String(navLabel)}`,
      ).toBeLessThanOrEqual(overflow.innerWidth);

      if (navLabel !== sections[sections.length - 1]) {
        await sidebar.drawerToggle.click();
        await expect(sidebar.drawerToggle).toHaveAttribute('aria-expanded', 'true');
      }
    }
  });

  test('applies dark-mode semantic tokens with accessible contrast and zero light error leaks', async ({
    appPage,
  }) => {
    await appPage.setViewportSize({ width: 1920, height: 1080 });
    const sidebar = new SidebarPage(appPage);
    const aiTriage = new AiTriagePage(appPage);
    const fileDispute = new FileDisputePage(appPage);

    await sidebar.themeGroup.getByRole('button', { name: 'Dark' }).click();
    await expect
      .poll(() => appPage.evaluate(() => document.documentElement.dataset.theme))
      .toBe('dark');

    await sidebar.navigateTo(/AI Triage & Copilot/i);
    await aiTriage.copilotTab.click();
    await expect(appPage.locator('#copilot-question-input')).toBeVisible();

    const copilotStyles = await appPage.evaluate(() => {
      const input = document.querySelector('#copilot-question-input');
      const root = getComputedStyle(document.documentElement);
      const body = getComputedStyle(document.body);
      const el = input ? getComputedStyle(input) : null;
      return {
        inputBg: el?.backgroundColor ?? '',
        inputColor: el?.color ?? '',
        bodyBg: body.backgroundColor,
        tokenBg: root.getPropertyValue('--diq-bg').trim(),
        tokenDanger: root.getPropertyValue('--diq-danger').trim(),
      };
    });

    const inputBgRgb = parseRgb(copilotStyles.inputBg);
    const inputFgRgb = parseRgb(copilotStyles.inputColor);
    const bodyBgRgb = parseRgb(copilotStyles.bodyBg);
    expect(inputBgRgb, `Invalid input bg color: ${copilotStyles.inputBg}`).not.toBeNull();
    expect(inputFgRgb, `Invalid input text color: ${copilotStyles.inputColor}`).not.toBeNull();
    expect(bodyBgRgb, `Invalid body bg color: ${copilotStyles.bodyBg}`).not.toBeNull();
    if (inputBgRgb !== null && inputFgRgb !== null && bodyBgRgb !== null) {
      expect(
        relativeLuminance(inputBgRgb),
        'Copilot input background must use dark theme surface',
      ).toBeLessThan(0.05);
      expect(
        copilotStyles.inputBg,
        'Copilot input background should match dark theme body surface',
      ).toBe(copilotStyles.bodyBg);
      expect(
        contrastRatio(inputFgRgb, inputBgRgb),
        'Copilot input text contrast must meet WCAG AA',
      ).toBeGreaterThanOrEqual(4.5);
    }

    // Trigger validation alert on File Dispute and assert dark-mode danger token (no hardcoded light error leaks)
    await sidebar.navigateTo(/File Dispute/i);
    await fileDispute.externalReferenceInput.fill('');
    await fileDispute.merchantNameInput.fill('');
    await fileDispute.cardholderClaimInput.fill('');
    await fileDispute.submitButton.click();
    const alert = appPage.getByRole('alert');
    await expect(alert).toBeVisible();

    const alertStyles = await appPage.evaluate(() => {
      const el = document.querySelector('[role="alert"]');
      const card = el?.closest('.diq-card');
      const style = el ? getComputedStyle(el) : null;
      const cardStyle = card ? getComputedStyle(card) : null;
      return {
        color: style?.color ?? '',
        bg: style?.backgroundColor ?? '',
        cardBg: cardStyle?.backgroundColor ?? '',
      };
    });
    const alertFg = parseRgb(alertStyles.color);
    const alertBg = parseRgb(alertStyles.bg);
    const cardBg = parseRgb(alertStyles.cardBg);
    expect(alertFg, `Invalid alert color: ${alertStyles.color}`).not.toBeNull();
    expect(cardBg, `Invalid card bg: ${alertStyles.cardBg}`).not.toBeNull();
    if (alertFg !== null && cardBg !== null) {
      const effectiveBg =
        alertBg !== null && alertBg.a > 0 ? blendOnBackground(alertBg, cardBg) : cardBg;
      expect(
        relativeLuminance(effectiveBg),
        'Dark mode alert background must not leak a light surface',
      ).toBeLessThan(0.15);
      expect(
        contrastRatio(alertFg, effectiveBg),
        'Dark mode alert text contrast must meet WCAG AA',
      ).toBeGreaterThanOrEqual(4.5);
    }

    // Check Analytics SLA urgency banners in dark mode (zero hardcoded light surfaces)
    await sidebar.navigateTo(/Analytics & Recovery/i);
    const bannerChecks = await appPage.evaluate(() => {
      const surface = getComputedStyle(document.body).backgroundColor;
      const banners = Array.from(document.querySelectorAll('.diq-banner')).map((node) => {
        const s = getComputedStyle(node);
        return {
          className: node.className,
          color: s.color,
          bg: s.backgroundColor,
        };
      });
      return { surface, banners };
    });
    expect(bannerChecks.banners.length).toBeGreaterThanOrEqual(3);
    const rootBg = parseRgb(bannerChecks.surface);
    expect(rootBg).not.toBeNull();
    if (rootBg !== null) {
      for (const b of bannerChecks.banners) {
        const fg = parseRgb(b.color);
        const bg = parseRgb(b.bg);
        expect(fg, `Invalid banner fg on ${b.className}: ${b.color}`).not.toBeNull();
        expect(bg, `Invalid banner bg on ${b.className}: ${b.bg}`).not.toBeNull();
        if (fg !== null && bg !== null) {
          const blended = blendOnBackground(bg, rootBg);
          expect(
            relativeLuminance(blended),
            `Banner ${b.className} must stay dark in dark theme`,
          ).toBeLessThan(0.15);
          expect(
            contrastRatio(fg, blended),
            `Banner ${b.className} text contrast must meet WCAG AA`,
          ).toBeGreaterThanOrEqual(4.5);
        }
      }
    }

    await sidebar.themeGroup.getByRole('button', { name: 'System' }).click();
  });

  test('renders single visible Evidence IDP dropzone, live USD preview, and Analytics proportion bars', async ({
    appPage,
  }) => {
    await appPage.setViewportSize({ width: 1440, height: 900 });
    const sidebar = new SidebarPage(appPage);
    const evidenceIdp = new EvidenceIdpPage(appPage);
    const fileDispute = new FileDisputePage(appPage);
    const analytics = new AnalyticsPage(appPage);

    // 1. Evidence IDP single visible upload surface (.diq-dropzone visible, #evidence-file-upload visually hidden yet functional)
    await sidebar.navigateTo(/Evidence IDP/i);
    const dropzone = appPage.locator('.diq-dropzone');
    await expect(dropzone).toBeVisible();

    const uploadSurfaceMetrics = await appPage.evaluate(() => {
      const input = document.querySelector('#evidence-file-upload');
      const dz = document.querySelector('.diq-dropzone');
      const inputRect = input ? input.getBoundingClientRect() : null;
      const dzRect = dz ? dz.getBoundingClientRect() : null;
      return {
        inputClasses: input?.className ?? '',
        inputWidth: inputRect?.width ?? 0,
        inputHeight: inputRect?.height ?? 0,
        dropzoneWidth: dzRect?.width ?? 0,
        dropzoneHeight: dzRect?.height ?? 0,
      };
    });
    expect(uploadSurfaceMetrics.inputClasses).toContain('diq-sr-only');
    expect(uploadSurfaceMetrics.inputWidth).toBeLessThanOrEqual(2);
    expect(uploadSurfaceMetrics.inputHeight).toBeLessThanOrEqual(2);
    expect(uploadSurfaceMetrics.dropzoneWidth).toBeGreaterThan(150);
    expect(uploadSurfaceMetrics.dropzoneHeight).toBeGreaterThan(36);

    await evidenceIdp.fileUploadInput.setInputFiles({
      name: 'ui-craft-check.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from(
        'Merchant: Acme Cloud\nTotal: $250.00 USD\nCard: 4111-1111-1111-1111\nEmail: check@example.com',
      ),
    });
    const maskedArticle = evidenceIdp.redactedArticle('****-****-****-1111');
    await expect(maskedArticle).toBeVisible();
    await expect(maskedArticle).toContainText('ui-craft-check.txt');
    const bodyText = (await appPage.locator('body').textContent()) ?? '';
    expect(bodyText).not.toContain('4111-1111-1111-1111');

    // 2. Live USD preview on File Dispute
    await sidebar.navigateTo(/File Dispute/i);
    await fileDispute.amountCentsInput.fill('123456');
    await expect(appPage.getByText('$1,234.56 USD', { exact: true })).toBeVisible();
    await fileDispute.amountCentsInput.fill('25000');
    await expect(appPage.getByText('$250.00 USD', { exact: true })).toBeVisible();

    // 3. State Breakdown proportion bars & 5-column KPI grid on Analytics (>= 1440px)
    await sidebar.navigateTo(/Analytics & Recovery/i);
    await expect(analytics.stateBreakdownHeading).toBeVisible();
    const propBars = appPage.locator('.diq-prop-bar');
    await expect(propBars).toHaveCount(9);
    await expect(propBars.locator('.diq-prop-bar-track')).toHaveCount(9);
    await expect(propBars.locator('.diq-prop-bar-fill')).toHaveCount(9);

    const gridCols = await appPage.evaluate(() => {
      const grid = document.querySelector('.diq-kpi-grid-5');
      if (!grid) {
        return 0;
      }
      return getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length;
    });
    expect(gridCols).toBe(5);
  });
});
