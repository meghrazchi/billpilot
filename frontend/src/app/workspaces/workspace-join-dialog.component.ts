import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';

@Component({
  selector: 'app-workspace-join-dialog',
  imports: [FormsModule, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule],
  template: `
    <h2 mat-dialog-title>Join Namespace</h2>
    <mat-dialog-content class="dialog-content">
      <mat-form-field appearance="outline">
        <mat-label>Invitation link or ID</mat-label>
        <input
          matInput
          [ngModel]="invitationValue()"
          (ngModelChange)="invitationValue.set($event ?? '')"
          (keyup.enter)="join()"
          placeholder="https://.../invitations/<id> or <id>"
        />
      </mat-form-field>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" mat-dialog-close>Cancel</button>
      <button mat-flat-button type="button" (click)="join()" [disabled]="!invitationValue().trim()">Join</button>
    </mat-dialog-actions>
  `,
  styles: [`
    h2[mat-dialog-title] {
      margin-bottom: 12px;
    }

    .dialog-content {
      min-width: min(520px, 84vw);
      padding: 18px 24px 8px !important;
      overflow: visible;
    }

    mat-form-field {
      width: 100%;
    }
  `]
})
export class WorkspaceJoinDialogComponent {
  private readonly dialogRef = inject(MatDialogRef<WorkspaceJoinDialogComponent, string>);
  readonly invitationValue = signal('');

  join(): void {
    const value = this.invitationValue().trim();
    if (value) {
      this.dialogRef.close(value);
    }
  }
}
