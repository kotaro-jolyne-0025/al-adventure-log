import { Component, inject, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule } from '@angular/material/dialog';

@Component({
  imports: [MatButtonModule, MatDialogModule],
  template: `
    <h2 mat-dialog-title>{{ data.name }}</h2>
    <mat-dialog-content>
      @if (imageFailed()) {
        <div class="fallback" aria-hidden="true">{{ data.initial }}</div>
      } @else {
        <img [src]="data.url" [alt]="data.name" (error)="imageFailed.set(true)" />
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button mat-dialog-close type="button">關閉</button>
    </mat-dialog-actions>
  `,
  styles: `
    h2 { overflow-wrap: anywhere; }
    img, .fallback {
      display: block;
      margin-inline: auto;
      max-width: min(100%, 300px);
      max-height: 55vh;
      object-fit: contain;
      border-radius: var(--radius-md);
    }
    .fallback {
      display: grid;
      place-items: center;
      aspect-ratio: 1;
      background: var(--bg-surface-elevated);
      color: var(--text-primary);
      font-size: 3rem;
    }
  `,
})
class AvatarPreviewDialogComponent {
  readonly data = inject<{ name: string; url: string; initial: string }>(MAT_DIALOG_DATA);
  readonly imageFailed = signal(false);
}

@Component({
  selector: 'app-avatar-preview',
  template: `
    <button #trigger type="button" aria-haspopup="dialog"
      [attr.aria-label]="'放大頭像：' + name()" (click)="open(trigger)">
      <ng-content />
    </button>
  `,
  styles: `
    :host, button { display: block; width: 100%; height: 100%; }
    button {
      position: relative;
      padding: 0;
      border: 0;
      border-radius: inherit;
      background: transparent;
      cursor: zoom-in;
    }
    button:focus-visible {
      outline: 3px solid white;
      outline-offset: -4px;
      box-shadow: inset 0 0 0 5px #18181b;
    }
  `,
})
export class AvatarPreviewComponent {
  readonly name = input.required<string>();
  readonly url = input.required<string>();
  readonly initial = input.required<string>();
  private readonly dialog = inject(MatDialog);

  protected open(trigger: HTMLButtonElement): void {
    trigger.focus({ preventScroll: true });
    this.dialog.open(AvatarPreviewDialogComponent, {
      width: '348px',
      maxWidth: 'calc(100vw - 24px)',
      data: { name: this.name(), url: this.url(), initial: this.initial() },
    });
  }
}
