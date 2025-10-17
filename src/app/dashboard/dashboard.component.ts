import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService, MenuItem, MenuResponse, OrderDetail, PaymentsResponse, PaymentTotalsRow } from '../services/api.service';
import { Router } from '@angular/router';
import { Subscription, interval } from 'rxjs';
import { DataSyncService } from '../services/data-sync.service';

type User = { username: string; group: string; role: string };

type OrderSummaryRow = { item: string; variant: string; count: number };

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './dashboard.component.html'
})
export class DashboardComponent implements OnInit, OnDestroy {
  user!: User;
  orders: Array<{ username: string; group: string; order: OrderDetail }> = [];
  isAdmin = false;
  today = new Date().toISOString().slice(0, 10);
  menu: { drinks: MenuItem[]; foods: MenuItem[] } = { drinks: [], foods: [] };
  loadingMenu = false;
  menuError = '';
  orderError = '';
  selectedDrink = '';
  selectedDrinkVariant = '';
  selectedFood = '';
  selectedFoodVariant = '';
  drinkVariants: string[] = [];
  foodVariants: string[] = [];
  drinkSummary: OrderSummaryRow[] = [];
  foodSummary: OrderSummaryRow[] = [];
  totalDrinkCount = 0;
  totalFoodCount = 0;
  legacyOrders = 0;
  paymentTotals: PaymentTotalsRow[] = [];
  paymentLog: Array<{ date: string; username: string }> = [];
  paymentError = '';
  todayPayer: string | null = null;
  registeringPayment = false;
  private refreshSub?: Subscription;
  private syncSubs: Subscription[] = [];
  private readonly syncOrigin = 'DashboardComponent';

  constructor(private api: ApiService, private router: Router, private sync: DataSyncService) { }

  ngOnInit() {
    const stored = localStorage.getItem('user');
    if (!stored) {
      window.location.href = '/login';
      return;
    }
    const parsed = JSON.parse(stored);
    const role = parsed.role ?? 'user';
    this.user = { username: parsed.username, group: parsed.group, role };
    this.isAdmin = this.user.role === 'admin';
    this.loadMenu();
    this.loadOrders();
    this.loadPayments();
    this.syncSubs.push(
      this.sync.on('menu', this.syncOrigin).subscribe(() => this.loadMenu(true))
    );
    this.syncSubs.push(
      this.sync.on('orders', this.syncOrigin).subscribe(() => this.loadOrders(false))
    );
    this.syncSubs.push(
      this.sync.on('payments', this.syncOrigin).subscribe(() => this.loadPayments(false))
    );
    this.refreshSub = interval(10000).subscribe(() => {
      this.loadMenu(true);
      this.loadOrders(false);
      this.loadPayments(false);
    });
  }

  ngOnDestroy(): void {
    this.refreshSub?.unsubscribe();
    this.syncSubs.forEach(sub => sub.unsubscribe());
  }

  loadPayments(showLoader = true) {
    if (showLoader) {
      this.paymentTotals = [];
      this.paymentLog = [];
      this.paymentError = '';
      this.todayPayer = null;
    }
    this.api.getPayments({
      group: this.user.group,
      role: this.user.role,
      username: this.user.username,
      date: this.today
    }).subscribe({
      next: (res: PaymentsResponse) => {
        this.paymentTotals = res.totals ?? [];
        this.paymentLog = res.log ?? [];
        this.todayPayer = res.payer?.username ?? null;
        this.paymentError = '';
      },
      error: (err) => {
        this.paymentError = err?.error?.message ?? 'Errore durante il caricamento dei pagamenti';
      }
    });
  }

  loadOrders(showLoader = true) {
    if (showLoader) {
      this.orders = [];
      this.drinkSummary = [];
      this.foodSummary = [];
      this.totalDrinkCount = 0;
      this.totalFoodCount = 0;
      this.legacyOrders = 0;
    }
    this.api.getOrders({ date: this.today, group: this.user.group, role: this.user.role })
      .subscribe((data: Array<{ username: string; group: string; order: OrderDetail }>) => {
        this.orders = data;
        this.updateSummary();
      });
  }

  sendOrder() {
    this.orderError = '';
    /* if (!this.selectedDrink || !this.selectedDrinkVariant || !this.selectedFood || !this.selectedFoodVariant) {
      this.orderError = 'Seleziona bevanda e cibo con le rispettive varianti';
      return;
    } */
    const hasDrink = this.selectedDrink !== '';
    const hasFood = this.selectedFood !== '';

    if (!hasDrink && !hasFood) {
      this.orderError = 'Seleziona almeno una bevanda o un cibo';
      return;
    }

    if (hasDrink && !this.selectedDrinkVariant) {
      this.orderError = 'Seleziona la variante della bevanda';
      return;
    }

    if (hasFood && !this.selectedFoodVariant) {
      this.orderError = 'Seleziona la variante del cibo';
      return;
    }

    const orderPayload: OrderDetail = {};
    if (hasDrink) {
      orderPayload.drink = { item: this.selectedDrink, variant: this.selectedDrinkVariant };
    }
    if (hasFood) {
      orderPayload.food = { item: this.selectedFood, variant: this.selectedFoodVariant };
    }

    this.api.saveOrder(this.user.username, this.user.group, orderPayload).subscribe({
      next: () => {
        this.orderError = '';
        this.loadOrders(false);
        this.sync.emit('orders', this.syncOrigin);
      },
      error: () => {
        this.orderError = 'Errore durante il salvataggio dell\'ordine';
      }
    });
  }

  logout() {
    localStorage.removeItem('user');
    window.location.href = '/login';
  }

  goToAdmin() {
    this.router.navigate(['/admin']);
  }

  goToMenuAdmin() {
    this.router.navigate(['/admin/menu']);
  }

  markAsPayer() {
    if (this.registeringPayment) {
      return;
    }
    this.paymentError = '';
    this.registeringPayment = true;
    this.api.registerPayment({
      group: this.user.group,
      role: this.user.role,
      payer: this.user.username,
      actor: this.user.username,
      date: this.today
    }).subscribe({
      next: () => {
        this.registeringPayment = false;
        this.loadPayments(false);
        this.sync.emit('payments', this.syncOrigin);
      },
      error: (err) => {
        this.paymentError = err?.error?.message ?? 'Errore durante la registrazione del pagamento';
        this.registeringPayment = false;
      }
    });
  }

  get hasUserPaidToday(): boolean {
    return this.todayPayer === this.user.username;
  }

  private loadMenu(preserveSelection = false) {
    if (!preserveSelection) {
      this.loadingMenu = true;
    }
    this.menuError = '';
    const previousSelections = preserveSelection ? {
      drink: this.selectedDrink,
      drinkVariant: this.selectedDrinkVariant,
      food: this.selectedFood,
      foodVariant: this.selectedFoodVariant
    } : null;
    this.api.getMenu().subscribe({
      next: (res: MenuResponse) => {
        this.menu = {
          drinks: res.drinks ?? [],
          foods: res.foods ?? []
        };
    if (previousSelections) {
      this.applyPreservedSelections(previousSelections);
    } else {
      this.initializeSelections();
    }
    if (this.menu.drinks.length === 0 && this.menu.foods.length === 0) {
      this.menuError = 'Definisci almeno una bevanda o un cibo nel pannello amministrativo';
    } else if (this.menu.drinks.length === 0) {
      this.menuError = 'Nessuna bevanda disponibile al momento';
    } else if (this.menu.foods.length === 0) {
      this.menuError = 'Nessun cibo disponibile al momento';
    }
    this.loadingMenu = false;
      },
      error: () => {
        this.menuError = 'Errore durante il caricamento del menu';
        this.loadingMenu = false;
      }
    });
  }

  private initializeSelections() {
    this.selectedDrink = this.menu.drinks[0]?.name ?? '';
    this.refreshDrinkVariants();
    this.selectedFood = this.menu.foods[0]?.name ?? '';
    this.refreshFoodVariants();
  }

  private applyPreservedSelections(selections: { drink: string; drinkVariant: string; food: string; foodVariant: string }) {
    const drinkNames = this.menu.drinks.map(item => item.name);
    const foodNames = this.menu.foods.map(item => item.name);

    if (selections.drink === '') {
      this.selectedDrink = '';
    } else if (drinkNames.includes(selections.drink)) {
      this.selectedDrink = selections.drink;
    } else {
      this.selectedDrink = this.menu.drinks[0]?.name ?? '';
    }
    this.refreshDrinkVariants();
    if (selections.drink === '') {
      this.selectedDrinkVariant = '';
    } else if (this.drinkVariants.includes(selections.drinkVariant)) {
      this.selectedDrinkVariant = selections.drinkVariant;
    }

    if (selections.food === '') {
      this.selectedFood = '';
    } else if (foodNames.includes(selections.food)) {
      this.selectedFood = selections.food;
    } else {
      this.selectedFood = this.menu.foods[0]?.name ?? '';
    }
    this.refreshFoodVariants();
    if (selections.food === '') {
      this.selectedFoodVariant = '';
    } else if (this.foodVariants.includes(selections.foodVariant)) {
      this.selectedFoodVariant = selections.foodVariant;
    }
  }

  onDrinkChange(name: string) {
    this.selectedDrink = name;
    this.refreshDrinkVariants();
  }

  onFoodChange(name: string) {
    this.selectedFood = name;
    this.refreshFoodVariants();
  }

  private refreshDrinkVariants() {
    if (!this.selectedDrink) {
      this.drinkVariants = [];
      this.selectedDrinkVariant = '';
      return;
    }
    const match = this.menu.drinks.find(item => item.name === this.selectedDrink);
    this.drinkVariants = match ? [...match.options] : [];
    if (!this.drinkVariants.includes(this.selectedDrinkVariant)) {
      this.selectedDrinkVariant = this.drinkVariants[0] ?? '';
    }
  }

  private refreshFoodVariants() {
    if (!this.selectedFood) {
      this.foodVariants = [];
      this.selectedFoodVariant = '';
      return;
    }
    const match = this.menu.foods.find(item => item.name === this.selectedFood);
    this.foodVariants = match ? [...match.options] : [];
    if (!this.foodVariants.includes(this.selectedFoodVariant)) {
      this.selectedFoodVariant = this.foodVariants[0] ?? '';
    }
  }

  private updateSummary() {
    const drinkMap = new Map<string, number>();
    const foodMap = new Map<string, number>();
    let legacyCount = 0;

    this.orders.forEach(order => {
      if (order.order.legacyText) {
        legacyCount += 1;
      }
      if (order.order.drink) {
        const key = `${order.order.drink.item}|||${order.order.drink.variant}`;
        drinkMap.set(key, (drinkMap.get(key) ?? 0) + 1);
      }
      if (order.order.food) {
        const key = `${order.order.food.item}|||${order.order.food.variant}`;
        foodMap.set(key, (foodMap.get(key) ?? 0) + 1);
      }
    });

    this.drinkSummary = Array.from(drinkMap.entries())
      .map(([key, count]) => {
        const [item, variant] = key.split('|||');
        return { item, variant, count };
      })
      .sort((a, b) => a.item.localeCompare(b.item) || a.variant.localeCompare(b.variant));

    this.totalDrinkCount = this.drinkSummary.reduce((sum, row) => sum + row.count, 0);

    this.foodSummary = Array.from(foodMap.entries())
      .map(([key, count]) => {
        const [item, variant] = key.split('|||');
        return { item, variant, count };
      })
      .sort((a, b) => a.item.localeCompare(b.item) || a.variant.localeCompare(b.variant));

    this.totalFoodCount = this.foodSummary.reduce((sum, row) => sum + row.count, 0);

    this.legacyOrders = legacyCount;
  }
}
