import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';

@Component({
  imports: [MatDialogModule, MatButtonModule],
  template: `
    <h2 mat-dialog-title>v{{ data.version }} 更新內容</h2>
    <mat-dialog-content>
      <ul>
        @for (highlight of data.highlights; track highlight) {
          <li>{{ highlight }}</li>
        }
      </ul>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button mat-dialog-close type="button">關閉</button>
    </mat-dialog-actions>
  `,
  styles: `
    mat-dialog-content { overscroll-behavior: contain; }
    ul { margin: 0; padding-inline-start: 1.4em; overflow-wrap: anywhere; }
    li + li { margin-block-start: .5em; }
  `,
})
export class VersionHighlightsDialogComponent {
  protected readonly data = inject<{ version: string; highlights: readonly string[] }>(MAT_DIALOG_DATA);
}
