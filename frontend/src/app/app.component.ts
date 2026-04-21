import { Component, inject } from '@angular/core';
import { AsyncPipe } from '@angular/common';
import { RouterLink, RouterOutlet } from '@angular/router';
import { AuthService } from '@auth0/auth0-angular';
import { MatButtonModule } from '@angular/material/button';
import { MatToolbarModule } from '@angular/material/toolbar';
import { AuthActions } from './auth/auth.actions';

@Component({
  selector: 'app-root',
  imports: [AsyncPipe, RouterLink, RouterOutlet, MatButtonModule, MatToolbarModule],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss'
})
export class AppComponent {
  readonly appName = 'BillPilot';
  readonly auth = inject(AuthService);
  readonly authActions = inject(AuthActions);
}
