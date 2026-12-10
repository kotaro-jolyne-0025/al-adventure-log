import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import type { VersionHighlight } from '../../../core/config/version-highlights';

@Component({
  imports: [MatDialogModule, MatButtonModule],
  template: `
    <h2 mat-dialog-title>更新內容</h2>
    <mat-dialog-content>
      <p class="version-caption">v{{ data.version }}</p>
      <ul role="list">
        @for (highlight of data.highlights; track highlight.title) {
          <li>
            <h3>{{ highlight.title }}</h3>
            <p>{{ highlight.description }}</p>
          </li>
        }
      </ul>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-flat-button mat-dialog-close type="button">關閉</button>
    </mat-dialog-actions>
  `,
  styles: `
    [mat-dialog-title] {
      color: var(--text-primary);
      font-weight: 700;
      padding-block-end: 0;
    }
    mat-dialog-content { overscroll-behavior: contain; overflow-wrap: anywhere; }
    .version-caption {
      margin: 0 0 1rem;
      color: var(--color-primary);
      font-size: .875rem;
      font-weight: 600;
    }
    ul { margin: 0; padding: 0; list-style: none; }
    li { padding-block: 14px; }
    li + li { border-block-start: 1px solid var(--border-subtle); }
    h3 { margin: 0; color: var(--text-primary); font-size: 1rem; font-weight: 700; line-height: 1.45; }
    li p { margin: 4px 0 0; color: var(--text-secondary); font-size: .875rem; line-height: 1.55; }
    mat-dialog-actions { padding: 8px 24px 20px; }
    button { min-block-size: 48px; min-inline-size: 88px; }
  `,
})
export class VersionHighlightsDialogComponent {
  protected readonly data = inject<{ version: string; highlights: readonly VersionHighlight[] }>(MAT_DIALOG_DATA);
}
