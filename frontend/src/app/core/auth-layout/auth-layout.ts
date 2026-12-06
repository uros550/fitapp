import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Theme } from '../theme';

// Layout of the sign-in screens: no navigation, only the brand, a theme switch and a card.
@Component({
  imports: [RouterOutlet],
  selector: 'app-auth-layout',
  styleUrl: './auth-layout.css',
  templateUrl: './auth-layout.html',
})
export class AuthLayout {
  protected readonly theme = inject(Theme);
}
