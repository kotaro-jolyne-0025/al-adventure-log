import { Component, DestroyRef, effect, inject, signal, afterNextRender, Injector } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';

import { RouterOutlet, RouterLink, Router, NavigationStart, NavigationEnd, NavigationCancel, NavigationError, NavigationSkipped } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { filter, fromEvent, take } from 'rxjs';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { MatDividerModule } from '@angular/material/divider';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatSnackBar } from '@angular/material/snack-bar';
import { AppUpdateService } from './core/services/app-update.service';
import { versionHighlights } from './core/config/version-highlights';
import { siteLinks } from './core/config/site-links';
import { version } from '../../package.json';
import { AuthService } from './core/services/auth.service';
import { ThemeService } from './core/services/theme.service';
import { ViewportService } from './core/services/viewport.service';
import { AppInstallService } from './core/services/app-install.service';
import { ConfirmDialogComponent } from './shared/components/confirm-dialog/confirm-dialog.component';
import { VersionHighlightsDialogComponent } from './shared/components/version-highlights-dialog/version-highlights-dialog.component';
import { DraftUpdateCoordinator } from './core/services/draft-update-coordinator.service';
import { ConnectionStatus } from './core/services/connection-status.service';
import type { CharacterShellComponent } from './features/characters/character-shell/character-shell.component';
import {
  LucideSun,
  LucideMoon,
  LucideUser,
  LucideChevronDown,
  LucideUsers,
  LucideIdCard,
  LucideGavel,
  LucideLogOut,
  LucideEllipsisVertical,
  LucideMail,
  LucideHeart,
} from '@lucide/angular';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    RouterOutlet,
    RouterLink,
    NgTemplateOutlet,
    MatToolbarModule,
    MatProgressBarModule,
    MatButtonModule,
    MatMenuModule,
    MatDividerModule,
    MatDialogModule,
    MatTooltipModule,
    LucideSun,
    LucideMoon,
    LucideUser,
    LucideChevronDown,
    LucideUsers,
    LucideIdCard,
    LucideGavel,
    LucideLogOut,
    LucideEllipsisVertical,
    LucideMail,
    LucideHeart,
  ],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  readonly siteLinks = siteLinks;
  readonly authService = inject(AuthService);
  readonly themeService = inject(ThemeService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly viewport = inject(ViewportService);
  private lastPath = "";
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  readonly appUpdate = inject(AppUpdateService);
  readonly appInstall = inject(AppInstallService);
  private readonly draftUpdate = inject(DraftUpdateCoordinator);
  protected readonly connection = inject(ConnectionStatus);
  protected readonly connectionMessages = {
    'offline-copy': '已離線，目前僅供查看。',
    'offline-empty': '已離線，連線後才能載入資料。',
    'offline-draft': '已離線，可繼續填寫草稿，連線後才能提交。',
    failed: '無法更新資料，請重試。',
  };
  readonly version = version;
  protected readonly highlights = versionHighlights[version];
  private readonly highlightsKey = `dnd_version_highlights:${version}`;
  private highlightsShown = false;
  private updateDialogOpen = false;

  readonly navigationPending = signal(false);
  private loadingNavigationId = 0;

  protected toolbarCharacter(outlet: RouterOutlet): CharacterShellComponent | undefined {
    if (outlet.isActivated && outlet.activatedRoute.routeConfig?.path === 'characters/:id') {
      return outlet.component as CharacterShellComponent;
    }
    return undefined;
  }

  protected skipToContent(event: Event): void {
    event.preventDefault();
    document.getElementById('main-content')?.focus();
  }

  constructor() {
    this.router.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(event => {
      if (event instanceof NavigationStart) {
        this.loadingNavigationId = event.id;
        this.navigationPending.set(true);
      } else if (event instanceof NavigationEnd || event instanceof NavigationCancel ||
                 event instanceof NavigationError || event instanceof NavigationSkipped) {
        if (event.id === this.loadingNavigationId) this.navigationPending.set(false);
      }
    });
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((event) => {
        const url = event.urlAfterRedirects;
        const path = url.split(/[?#]/)[0];
        if (path !== this.lastPath) {
          this.lastPath = path;
          afterNextRender(() => {
            document.getElementById('main-content')?.focus({ preventScroll: true });
            this.maybeShowVersionHighlights();
          }, { injector: this.injector });
        }
      });
    this.dialog.afterAllClosed.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.maybeShowVersionHighlights());
    fromEvent(document, 'visibilitychange').pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.maybeShowVersionHighlights());
    this.router.events
      .pipe(filter((e): e is NavigationError => e instanceof NavigationError))
      .subscribe(event => {
        if (navigator.onLine === false || event.error instanceof TypeError) {
          this.snackBar.open('無法載入此頁面。請確認連線後重試。', '重試', {
            duration: 8000, verticalPosition: 'top', horizontalPosition: 'right',
          }).onAction().pipe(take(1)).subscribe(() => this.documentReload());
        }
      });
    effect(() => {
      if (this.appUpdate.needsReload()) this.showUpdateNotice();
    });
    effect(() => {
      if (this.authService.logoutPending()) {
        this.snackBar.open('已在此裝置登出；連線後會完成安全清除。', '關閉', { duration: 8000 });
      }
      if (this.authService.lockUnsupported()) {
        this.snackBar.open('此瀏覽器不支援安全登入同步，請更新瀏覽器後再登入。', '關閉', { duration: 8000 });
      }
    });
  }

  async checkForUpdates(): Promise<void> {
    const alreadyReady = this.appUpdate.needsReload();
    await this.appUpdate.checkForUpdates();
    if (this.appUpdate.needsReload()) {
      if (alreadyReady) this.showUpdateNotice();
    } else {
      this.snackBar.open(this.appUpdate.message(), '關閉', {
        duration: 3000, verticalPosition: 'top', horizontalPosition: 'right',
      });
    }
  }

  private maybeShowVersionHighlights(): void {
    if (this.highlightsShown || !this.highlights?.length || !this.router.navigated || !this.lastPath || this.navigationPending()) return;
    if (this.dialog.openDialogs.length || document.visibilityState === 'hidden') return;
    // Browse routes are eligible. New routes must opt in before they can interrupt a player.
    const browsePage = /^(?:\/|\/legal|\/characters(?:\/[^/]+\/(?:inventory|adventures(?:\/(?!new$)[^/]+)?))?)$/;
    if (!browsePage.test(this.lastPath)) return;

    const showIfNew = () => {
      if (this.destroyRef.destroyed || this.highlightsShown || this.navigationPending() ||
          this.dialog.openDialogs.length || !browsePage.test(this.lastPath) || document.visibilityState === 'hidden') return;
      try {
        if (localStorage.getItem(this.highlightsKey)) return;
      } catch { /* The current page still tracks the notice when storage is unavailable. */ }
      this.openVersionHighlights(false);
    };
    if (navigator.locks) void navigator.locks.request(this.highlightsKey, showIfNew).catch(showIfNew);
    else showIfNew();
  }

  protected openVersionHighlights(fromMenu = true): void {
    if (!this.highlights?.length || this.dialog.getDialogById('version-highlights')) return;
    const trigger = fromMenu ? document.querySelector<HTMLButtonElement>(
      this.authService.isAuthenticated() ? '.user-pill-btn' : '.more-menu-btn',
    ) : null;
    const ref = this.dialog.open(VersionHighlightsDialogComponent, {
      id: 'version-highlights', width: '480px', maxWidth: '92vw',
      data: { version, highlights: this.highlights }, restoreFocus: !fromMenu,
    });
    this.highlightsShown = true;
    try { localStorage.setItem(this.highlightsKey, 'shown'); } catch { /* See maybeShowVersionHighlights. */ }
    if (trigger) ref.afterClosed().pipe(take(1)).subscribe(() => trigger.focus());
  }

  private showUpdateNotice(): void {
    const message = this.appUpdate.reloadRequired()
      ? '目前版本需要重新載入，請先儲存資料。'
      : '新版已準備好，可重新整理以更新。';
    this.snackBar.open(message, '重新整理', {
      duration: 8000, verticalPosition: 'top', horizontalPosition: 'right',
    }).onAction().pipe(take(1)).subscribe(() => this.confirmUpdate());
  }

  confirmUpdate(): void {
    if (!this.appUpdate.needsReload() || this.updateDialogOpen) return;
    this.updateDialogOpen = true;
    this.dialog.open(ConfirmDialogComponent, {
      width: '480px',
      maxWidth: '92vw',
      autoFocus: 'button',
      data: {
        title: '確認重新整理',
        message: '重新整理會清除尚未儲存的輸入。請先儲存正在編輯的資料，再重新整理。',
        confirmText: '重新整理',
        cancelText: '繼續使用',
      },
    }).afterClosed().pipe(take(1)).subscribe(async confirmed => {
      this.updateDialogOpen = false;
      if (confirmed !== true) return;
      if (await this.draftUpdate.prepareReload()) this.appUpdate.reload();
      else this.snackBar.open('草稿尚未暫存，請重試保存，或先送出紀錄再更新。', '關閉', { duration: 6000 });
    });
  }

  async installApp(): Promise<void> {
    const result = await this.appInstall.install();
    if (result === 'accepted') return;
    const view = document.defaultView;
    const isIos = /iPad|iPhone|iPod/.test(view?.navigator.userAgent ?? '') ||
      (view?.navigator.platform === 'MacIntel' && view.navigator.maxTouchPoints > 1);
    const message = result === 'instructions'
      ? isIos
        ? '在 Safari 點選「分享」，再選「加入主畫面」。'
        : '請開啟瀏覽器選單，選擇「安裝應用程式」或「加入主畫面」。'
      : '安裝已取消。你可以稍後再試。';
    this.snackBar.open(message, '關閉', { duration: 7000 });
  }

  private documentReload(): void {
    window.location.reload();
  }

  openContactDialog(): void {
    const trigger = document.querySelector<HTMLButtonElement>(
      this.authService.isAuthenticated() ? '.user-pill-btn' : '.more-menu-btn',
    );
    void import('./shared/components/contact-dialog/contact-dialog.component').then(({ ContactDialogComponent }) => {
      if (this.destroyRef.destroyed) return;
      this.dialog.open(ContactDialogComponent, {
        width: '480px', maxWidth: '92vw', restoreFocus: false, ariaLabel: '聯絡我',
      }).afterClosed().pipe(take(1)).subscribe(() => trigger?.focus());
    });
  }

  openEditProfileDialog(): void {
    const currentUser = this.authService.currentUser();
    if (!currentUser) return;

    void import('./features/auth/edit-profile-dialog/edit-profile-dialog.component').then(({ EditProfileDialogComponent }) => {
      if (this.destroyRef.destroyed) return;
      this.dialog.open(EditProfileDialogComponent, {
        width: '400px',
        data: { user: currentUser },
      });
    });
  }

  logout(): void {
    this.authService.logout(true);
  }
}
