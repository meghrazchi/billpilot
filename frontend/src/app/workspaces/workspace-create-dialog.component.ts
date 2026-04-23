import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';

@Component({
  selector: 'app-workspace-create-dialog',
  imports: [FormsModule, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule],
  template: `
    <h2 mat-dialog-title>Create New Workspace</h2>
    <mat-dialog-content class="dialog-content">
      <mat-form-field appearance="outline">
        <mat-label>Workspace name</mat-label>
        <input matInput [(ngModel)]="name" />
      </mat-form-field>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" mat-dialog-close>Cancel</button>
      <button mat-flat-button type="button" (click)="save()" [disabled]="!name().trim()">Create</button>
    </mat-dialog-actions>
  `,
  styles: [`
    h2[mat-dialog-title] {
      margin-bottom: 12px;
    }

    .dialog-content {
      min-width: min(420px, 80vw);
      padding: 18px 24px 8px !important;
      overflow: visible;
    }

    mat-form-field {
      width: 100%;
    }
  `]
})
export class WorkspaceCreateDialogComponent {
  private readonly dialogRef = inject(MatDialogRef<WorkspaceCreateDialogComponent, string>);
  readonly name = signal('');

  save(): void {
    const value = this.name().trim();
    if (value) {
      this.dialogRef.close(value);
    }
  }
}
