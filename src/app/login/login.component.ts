import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../services/api.service';

type LoginResponse = { success: boolean; username: string; group: string; role: string; message?: string };

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './login.component.html'
})
export class LoginComponent {
  username = '';
  password = '';
  error = '';
  loading = false;

  constructor(private readonly api: ApiService, private readonly router: Router) {}

  onLogin() {
    this.error = '';
    this.loading = true;
    this.api.login(this.username, this.password).subscribe({
      next: (res: LoginResponse) => {
        if (res.success) {
          localStorage.setItem('user', JSON.stringify(res));
          this.router.navigate(['/dashboard']);
        } else {
          this.error = res.message ?? 'Credenziali errate';
        }
        this.loading = false;
      },
      error: (err: any) => {
        this.error = err?.error?.message ?? 'Errore di rete';
        this.loading = false;
      }
    });
  }
}
