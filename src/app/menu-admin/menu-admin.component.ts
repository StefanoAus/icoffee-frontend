import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { ApiService, MenuItem, MenuResponse, SuccessResponse } from '../services/api.service';
import { Subscription, interval } from 'rxjs';
import { DataSyncService } from '../services/data-sync.service';

type CategoryKey = 'drinks' | 'foods';

type NewItemForm = { name: string; option: string };

type EditingState = {
  category: CategoryKey;
  originalName: string;
  name: string;
  options: string[];
  newOption: string;
};

@Component({
  selector: 'app-menu-admin',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './menu-admin.component.html'
})
export class MenuAdminComponent implements OnInit, OnDestroy {
  menu: { drinks: MenuItem[]; foods: MenuItem[] } = { drinks: [], foods: [] };
  loading = false;
  error = '';
  success = '';
  newItem: Record<CategoryKey, NewItemForm> = {
    drinks: { name: '', option: '' },
    foods: { name: '', option: '' }
  };
  editing: EditingState | null = null;
  private refreshSub?: Subscription;
  private syncSubs: Subscription[] = [];
  private readonly syncOrigin = 'MenuAdminComponent';

  constructor(
    private readonly api: ApiService,
    private readonly router: Router,
    private readonly sync: DataSyncService
  ) {}

  ngOnInit(): void {
    const stored = localStorage.getItem('user');
    if (!stored) {
      this.router.navigate(['/login']);
      return;
    }
    const parsed = JSON.parse(stored);
    if (parsed.role !== 'admin') {
      this.router.navigate(['/dashboard']);
      return;
    }
    this.loadMenu();
    this.syncSubs.push(
      this.sync.on('menu', this.syncOrigin).subscribe(() => this.loadMenu(false))
    );
    this.refreshSub = interval(10000).subscribe(() => this.loadMenu(false));
  }

  ngOnDestroy(): void {
    this.refreshSub?.unsubscribe();
    this.syncSubs.forEach(sub => sub.unsubscribe());
  }

  loadMenu(showLoader = true): void {
    if (showLoader) {
      this.loading = true;
    }
    this.error = '';
    this.api.getMenu().subscribe({
      next: (res: MenuResponse) => {
        this.menu = {
          drinks: res.drinks ?? [],
          foods: res.foods ?? []
        };
        if (showLoader) {
          this.loading = false;
        }
      },
      error: (err: HttpErrorResponse) => {
        this.error = this.extractErrorMessage(err, 'Errore durante il caricamento del menu');
        if (showLoader) {
          this.loading = false;
        }
      }
    });
  }

  startEdit(category: CategoryKey, item: MenuItem): void {
    this.editing = {
      category,
      originalName: item.name,
      name: item.name,
      options: [...item.options],
      newOption: ''
    };
    this.success = '';
    this.error = '';
  }

  cancelEdit(): void {
    this.editing = null;
  }

  addOption(): void {
    if (!this.editing) return;
    const trimmed = this.editing.newOption.trim();
    if (!trimmed) {
      this.error = 'Inserisci il nome della variante prima di aggiungerla';
      return;
    }
    if (this.editing.options.includes(trimmed)) {
      this.error = 'La variante è già presente';
      return;
    }
    this.editing.options.push(trimmed);
    this.editing.newOption = '';
    this.error = '';
  }

  removeOption(index: number): void {
    if (!this.editing) return;
    if (this.editing.options.length <= 1) {
      this.error = 'Ogni voce deve avere almeno una variante';
      return;
    }
    this.editing.options.splice(index, 1);
  }

  createItem(category: CategoryKey): void {
    this.error = '';
    this.success = '';
    const form = this.newItem[category];
    const name = form.name.trim();
    const option = form.option.trim();
    if (!name || !option) {
      this.error = 'Specifica il nome della voce e almeno una variante';
      return;
    }
    this.api.createMenuItem('admin', category, { name, options: [option] }).subscribe({
      next: (_res: SuccessResponse) => {
        this.success = `${category === 'drinks' ? 'Bevanda' : 'Cibo'} ${name} creato con successo`;
        this.newItem[category] = { name: '', option: '' };
        this.loadMenu();
        this.sync.emit('menu', this.syncOrigin);
      },
      error: (err: HttpErrorResponse) => {
        this.error = this.extractErrorMessage(err, 'Errore durante la creazione della voce');
      }
    });
  }

  saveEdit(): void {
    if (!this.editing) return;
    const category = this.editing.category;
    const originalName = this.editing.originalName;
    const newName = this.editing.name.trim();
    const options = this.editing.options.map(opt => opt.trim()).filter(opt => opt !== '');
    if (!newName) {
      this.error = 'Il nome della voce non può essere vuoto';
      return;
    }
    if (options.length === 0) {
      this.error = 'Inserisci almeno una variante valida';
      return;
    }
    const uniqueOptions = options.filter((opt, index) => options.indexOf(opt) === index);
    this.api.updateMenuItem('admin', category, originalName, { newName, options: uniqueOptions }).subscribe({
      next: (_res: SuccessResponse) => {
        this.success = `Voce aggiornata con successo`;
        this.editing = null;
        this.loadMenu();
        this.sync.emit('menu', this.syncOrigin);
      },
      error: (err: HttpErrorResponse) => {
        this.error = this.extractErrorMessage(err, 'Errore durante il salvataggio delle modifiche');
      }
    });
  }

  deleteItem(category: CategoryKey, name: string): void {
    if (!confirm(`Vuoi eliminare ${name}?`)) {
      return;
    }
    this.error = '';
    this.success = '';
    this.api.deleteMenuItem('admin', category, name).subscribe({
      next: (_res: SuccessResponse) => {
        this.success = `${name} eliminato`;
        if (this.editing && this.editing.originalName === name) {
          this.editing = null;
        }
        this.loadMenu();
        this.sync.emit('menu', this.syncOrigin);
      },
      error: (err: HttpErrorResponse) => {
        this.error = this.extractErrorMessage(err, 'Errore durante l\'eliminazione');
      }
    });
  }

  isEditing(category: CategoryKey, name: string): boolean {
    return !!this.editing && this.editing.category === category && this.editing.originalName === name;
  }

  trackByName(_index: number, item: MenuItem): string {
    return item.name;
  }

  goToUsers(): void {
    this.router.navigate(['/admin']);
  }

  goToGroups(): void {
    this.router.navigate(['/admin/groups']);
  }

  goBack(): void {
    this.router.navigate(['/dashboard']);
  }

  private extractErrorMessage(err: HttpErrorResponse, fallback: string): string {
    const payload = (err?.error ?? {}) as { message?: string };
    return payload.message ?? fallback;
  }
}
