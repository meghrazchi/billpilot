import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatRadioModule } from '@angular/material/radio';
import { TranslatePipe } from '../i18n/translate.pipe';
import { FormDialog } from '../shared/form-dialog';
import { roleDescriptions, roleLabels } from '../shared/labels';
import { DialogActionsComponent } from '../shared/ui/dialog-actions.component';
import { WorkspaceRole } from './workspace.models';
import { WorkspaceService } from './workspace.service';

@Component({
  selector: 'app-invite-dialog',
  imports: [
    DialogActionsComponent, FormsModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatRadioModule, TranslatePipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form #form="ngForm" (ngSubmit)="save()">
      <h2 mat-dialog-title>{{ 'Invite someone' | t }}</h2>
      <mat-dialog-content>
        <div class="form">
          <mat-form-field appearance="outline">
            <mat-label>{{ 'Email' | t }}</mat-label>
            <input matInput type="email" name="email" [(ngModel)]="email" required email autocomplete="off" />
          </mat-form-field>
          <mat-radio-group name="role" [(ngModel)]="role" [attr.aria-label]="'Role' | t">
            @for (option of workspaces.grantableRoles(); track option) {
              <mat-radio-button [value]="option">
                {{ roleLabels[option] | t }}<br /><span class="muted">{{ roleDescriptions[option] | t }}</span>
              </mat-radio-button>
            }
          </mat-radio-group>
        </div>
      </mat-dialog-content>
      <app-dialog-actions [saving]="saving()" [error]="error()" [invalid]="form.invalid" action="Send invitation" />
    </form>
  `,
  styles: `mat-radio-group { display: grid; gap: 6px; margin-left: -10px; }`
})
export class InviteDialogComponent extends FormDialog {
  readonly workspaces = inject(WorkspaceService);
  readonly roleLabels = roleLabels;
  readonly roleDescriptions = roleDescriptions;
  email = '';
  role: WorkspaceRole = 'MEMBER';

  save(): Promise<void> {
    return this.submit(() => this.workspaces.inviteMemberMutation.mutateAsync({ email: this.email.trim(), role: this.role }));
  }
}
