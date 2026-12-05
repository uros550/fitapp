import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ProfileMenu } from './profile-menu';

interface NavItem {
  label: string;
  path: string;
  // Home is "/" and would otherwise look active on every page
  exact: boolean;
  // SVG path data (24x24 grid, drawn as a stroke), see shell.css for the styling
  icon: string;
}

@Component({
  imports: [RouterLink, RouterLinkActive, RouterOutlet, ProfileMenu],
  selector: 'app-shell',
  styleUrl: './shell.css',
  templateUrl: './shell.html',
})
export class Shell {
  protected readonly navItems: NavItem[] = [
    { label: 'Home', path: '/', exact: true, icon: 'M3 11l9-8 9 8M5 9.5V20h5v-6h4v6h5V9.5' },
    {
      label: 'Nutrition',
      path: '/nutrition',
      exact: false,
      icon: 'M12 7C10 5 5 5.5 5 11C5 15 8 20 10.5 20C11.5 20 11.5 19.5 12 19.5C12.5 19.5 12.5 20 13.5 20C16 20 19 15 19 11C19 5.5 14 5 12 7ZM12 7C12 5 13 3.5 15 3',
    },
    {
      label: 'Workouts',
      path: '/workouts',
      exact: false,
      icon: 'M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11',
    },
    {
      label: 'Statistics',
      path: '/statistics',
      exact: false,
      icon: 'M5 20V11M12 20V4M19 20v-6',
    },
  ];
}
