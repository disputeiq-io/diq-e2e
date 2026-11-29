import { expect, test } from '../fixtures/appFixture';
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
});
