import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';

import { ButtonComponent } from '../../../../../shared/ui/button/button.component';
import { ListComponent, ListItem } from '../../../../../shared/ui/list/list.component';
import { TextFieldComponent, TextFieldOption } from '../../../../../shared/ui/text-field/text-field.component';
import { FormTableSearchComponent } from '../../../../../shared/components/form-table-search/form-table-search.component';
import { PaginationComponent } from '../../../../../shared/components/pagination/pagination.component';
import {
  CATEGORIAS_GASTO,
  ESTRUCTURA_GASTOS_ANIOS,
  ESTRUCTURA_GASTOS_ARBOL,
  ESTRUCTURA_GASTOS_FILAS,
  FUENTES_FINANCIAMIENTO,
  GENERICAS_GASTO,
  TIPOS_MODIFICACION,
  formatoMonto,
  montoAjustadoAnio,
  totalColumna,
} from '../../models/estructura-gastos.model';

/**
 * Una fila de la grilla: su clasificación y su estado editable. Las filas del diseño traen la clasificación fija
 * (`esNueva: false`); las que agrega «Agregar Variable» (`esNueva: true`) la eligen con selects y parten de asignación 0.
 */
interface FilaGrilla {
  /** `true` si la agregó el usuario: Fuente, Categoría y Genérica son selects editables y la asignación arranca en 0. */
  esNueva: boolean;
  fuente: string;
  categoria: string;
  generica: string;
  /** Asignación presupuestaria por año (fija en las filas del diseño; 0 en las agregadas). */
  asignacion: number[];
  /** Tipo de modificación elegido (vacío = fila sin empezar; con los campos de ajuste deshabilitados). */
  tipo: string;
  /** Ajuste por año tal como se escribe (texto; puede llevar signo). Se parsea para calcular el monto ajustado. */
  ajuste: string[];
  /** `true` tras pulsar el check: recién entonces se muestra el «Monto ajustado» y entra a su TOTAL. */
  confirmado: boolean;
}

/**
 * «Registro de estructura de gastos» del formulario de Modificación de la APM (maqueta visual).
 *
 * Arma el diseño con componentes del kit: el árbol lateral es `siaf-list` como tarjetas seleccionables, la barra de
 * búsqueda es `siaf-form-table-search`, el «Tipo de modificación» y los campos de «Ajuste» son `siaf-input`, y el pie
 * es `siaf-pagination`. Lo único propio es la tabla multianual, porque el kit no tiene una con cabeceras agrupadas:
 * va dentro de un contenedor con esquinas redondeadas y se desplaza en horizontal, tanto con la barra de abajo como
 * **arrastrando con el mouse** sobre la tabla. Los datos son fijos (los del diseño); se calcula el «Monto ajustado»
 * por año y la fila TOTAL.
 *
 * @usar
 * - Dentro del formulario de solicitud SRMA (`modificacion-apm-request`), como sección sobre la justificación.
 * @evitar
 * - Para un listado de documentos con selección y paginación real: `siaf-documents-records-table` + grilla estándar.
 * - Reutilizarla en otro proceso: es específica de la estructura de gastos de la APM.
 * @accesibilidad
 * - **1.3.1 Información y relaciones (A)**: `<table>` con dos filas de cabecera agrupadas (`colspan`/`rowspan`) y celdas
 *   `<th>` por grupo y por año; la columna de acciones lleva `<th>` vacío. El árbol y el buscador heredan la
 *   accesibilidad de `siaf-list` y `siaf-form-table-search`.
 * - El arrastre para desplazar es una ayuda con el puntero; el teclado (Tab/flechas sobre el scroll) y la barra siguen
 *   disponibles, así que no es la única forma de moverse.
 */
@Component({
  selector: 'siaf-estructura-gastos',
  standalone: true,
  imports: [ButtonComponent, FormTableSearchComponent, ListComponent, PaginationComponent, TextFieldComponent],
  templateUrl: './estructura-gastos.component.html',
  styles: `
    /* Marco rectangular (sin redondeo) que recorta la tabla. */
    .eg-frame {
      overflow: hidden;
      border: var(--sys-border-linear-thin) solid var(--sys-color-divider-default);
      background: var(--sys-color-bg-surfaces-surface);
    }
    .eg-scroll {
      position: relative; /* contiene el ancho de la tabla; sin esto rompe el scroll del documento. */
      overflow-x: auto;
      overflow-y: hidden;
      cursor: grab;
    }
    /*
     * Cuando un combo de la grilla está abierto, su lista cae por debajo de la fila y el scroll la recortaría.
     * Mientras hay un select abierto (aria-expanded) soltamos el recorte: el scroll deja ver la lista y el marco
     * recorta solo en horizontal (overflow-x: clip permite overflow-y visible) para no desbordar la página.
     */
    :host ::ng-deep .eg-scroll:has(button[aria-haspopup='listbox'][aria-expanded='true']) {
      overflow: visible;
    }
    :host ::ng-deep .eg-frame:has(button[aria-haspopup='listbox'][aria-expanded='true']) {
      overflow-x: clip;
      overflow-y: visible;
    }
    .eg-scroll.eg-dragging {
      cursor: grabbing;
      user-select: none;
    }
    .eg-table {
      border-collapse: collapse;
      width: max-content;
      min-width: 100%;
      font-size: var(--sys-typography-size-body-2);
      /* Todo el contenido de la grilla en mayúscula (encabezados, celdas y controles). */
      text-transform: uppercase;
    }
    .eg-th,
    .eg-td {
      padding: var(--sys-padding-base-sm) var(--sys-padding-base-md);
      white-space: nowrap;
      border-bottom: var(--sys-border-linear-thin) solid var(--sys-color-divider-default);
      vertical-align: middle;
    }
    .eg-th {
      background: var(--sys-color-bg-surfaces-surface-high);
      color: var(--sys-color-text-neutral-high);
      font-size: var(--sys-typography-size-caption-1);
      font-weight: var(--sys-typography-weight-bold);
      line-height: 1.2;
      text-transform: uppercase;
      text-align: left;
      border-bottom: var(--sys-border-linear-thin) solid var(--sys-color-divider-strong);
    }
    .eg-td {
      color: var(--sys-color-text-neutral-high);
    }
    .eg-th--group,
    .eg-th--year {
      text-align: center;
    }
    .eg-num {
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    .eg-td--total {
      background: var(--sys-color-bg-surfaces-surface-high);
      color: var(--sys-color-text-neutral-high);
      font-weight: var(--sys-typography-weight-bold);
    }
    /* Sobre los controles manda el puntero, no el cursor de arrastre. */
    .eg-scroll :is(input, select, button, a) {
      cursor: auto;
    }
    /* En los campos de la grilla no mostramos la etiqueta flotante del kit (solo placeholder/valor). */
    :host ::ng-deep .eg-td siaf-input span[class*='top-2.5'] {
      display: none;
    }
    /* Todo en mayúscula también en los selects y sus opciones: el kit fuerza text-transform:none y tapa el de la tabla. */
    :host ::ng-deep .eg-td siaf-input,
    :host ::ng-deep .eg-td siaf-input * {
      text-transform: uppercase !important;
    }
    /* Los íconos Material usan ligaduras (el glifo es el texto «expand_more»): mayúscula los rompería, se dejan intactos. */
    :host ::ng-deep .eg-td siaf-input siaf-icon,
    :host ::ng-deep .eg-td siaf-input siaf-icon * {
      text-transform: none !important;
    }
    /*
     * Check y X: en el diseño son solo el ícono (sin recuadro), también deshabilitados. El estilo disabled del kit
     * les pone un fondo blanco con capa gris; aquí lo quitamos y queda únicamente el ícono en gris.
     */
    :host ::ng-deep .eg-td siaf-button button:disabled {
      background-color: transparent !important;
    }
    :host ::ng-deep .eg-td siaf-button button:disabled::before {
      background-color: transparent !important;
    }
    /* Semaforización del ajuste: borde y texto en verde si el monto es positivo, en rojo si es negativo. */
    :host ::ng-deep .eg-ajuste--pos span[class*='h-10'] {
      border-color: var(--sys-color-border-feedback-success) !important;
    }
    :host ::ng-deep .eg-ajuste--pos input {
      color: var(--sys-color-text-feedback-success) !important;
    }
    :host ::ng-deep .eg-ajuste--neg span[class*='h-10'] {
      border-color: var(--sys-color-border-feedback-danger) !important;
    }
    :host ::ng-deep .eg-ajuste--neg input {
      color: var(--sys-color-text-feedback-danger) !important;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EstructuraGastosComponent {
  readonly anios = ESTRUCTURA_GASTOS_ANIOS;

  /** Expuesto a la plantilla para formatear los montos de cada celda. */
  readonly formatoMonto = formatoMonto;

  /** Árbol lateral como ítems de `siaf-list` (ícono `arrow_right`, como el diseño). */
  readonly listItems: ListItem[] = ESTRUCTURA_GASTOS_ARBOL.map((n) => ({ id: n.id, title: n.label, icon: 'arrow_right' }));
  /** Nodo activo del árbol (solo visual). */
  readonly nodoActivo = signal<string>('gastos');

  /** Opciones de los selects de clasificación y de tipo de modificación. */
  readonly fuenteOptions: TextFieldOption[] = FUENTES_FINANCIAMIENTO.map((v) => ({ label: v, value: v }));
  readonly categoriaOptions: TextFieldOption[] = CATEGORIAS_GASTO.map((v) => ({ label: v, value: v }));
  readonly genericaOptions: TextFieldOption[] = GENERICAS_GASTO.map((v) => ({ label: v, value: v }));
  readonly tipoOptions: TextFieldOption[] = TIPOS_MODIFICACION.map((t) => ({ label: t, value: t }));

  /** Filas de la grilla: las del diseño más las que agregue el usuario. Cada una lleva su clasificación y su estado. */
  readonly filas = signal<FilaGrilla[]>(
    ESTRUCTURA_GASTOS_FILAS.map((f) => ({
      esNueva: false,
      fuente: f.fuente,
      categoria: f.categoria,
      generica: f.generica,
      asignacion: [...f.asignacion],
      tipo: '',
      ajuste: this.anios.map(() => ''),
      confirmado: false,
    })),
  );

  // ── Desplazamiento arrastrando con el mouse ─────────────────────────────────
  /** `true` mientras se arrastra: cambia el cursor y evita seleccionar texto. */
  readonly arrastrando = signal(false);
  private arrastre: { inicioX: number; inicioScroll: number; punteroId: number } | null = null;

  /** Inicia el arrastre, salvo sobre un control (input, select, botón): ahí manda el puntero. */
  iniciarArrastre(evento: PointerEvent): void {
    const objetivo = evento.target as HTMLElement;
    if (objetivo.closest('input, select, button, a, siaf-input, siaf-button, [role="option"]')) return;
    const el = evento.currentTarget as HTMLElement;
    this.arrastre = { inicioX: evento.clientX, inicioScroll: el.scrollLeft, punteroId: evento.pointerId };
    el.setPointerCapture(evento.pointerId);
    this.arrastrando.set(true);
  }

  moverArrastre(evento: PointerEvent): void {
    if (!this.arrastre) return;
    const el = evento.currentTarget as HTMLElement;
    el.scrollLeft = this.arrastre.inicioScroll - (evento.clientX - this.arrastre.inicioX);
  }

  terminarArrastre(evento: PointerEvent): void {
    if (!this.arrastre) return;
    const el = evento.currentTarget as HTMLElement;
    try {
      el.releasePointerCapture(this.arrastre.punteroId);
    } catch {
      /* el puntero ya se liberó */
    }
    this.arrastre = null;
    this.arrastrando.set(false);
  }

  // ── Lectura del estado de una fila ──────────────────────────────────────────
  /** Tipo elegido para una fila (vacío si no se eligió). */
  tipoDeFila(indice: number): string {
    return this.filas()[indice].tipo;
  }

  /** `true` cuando la fila ya tiene tipo: entonces se habilitan los campos de ajuste de esos años. */
  ajusteHabilitado(indice: number): boolean {
    return this.filas()[indice].tipo !== '';
  }

  /** Texto a mostrar en el campo de ajuste de un año: lo escrito si está habilitado; si no, «S/ 0.00». */
  ajusteTexto(indiceFila: number, indiceAnio: number): string {
    return this.ajusteHabilitado(indiceFila) ? this.filas()[indiceFila].ajuste[indiceAnio] : 'S/ 0.00';
  }

  /** `true` si la fila está confirmada (check pulsado): recién ahí se muestra el monto ajustado. */
  filaConfirmada(indice: number): boolean {
    return this.filas()[indice].confirmado;
  }

  /** Se puede confirmar (check activo) cuando hay tipo elegido. */
  puedeConfirmar(indice: number): boolean {
    return this.ajusteHabilitado(indice);
  }

  /** Hay algo que limpiar (X activa) cuando hay tipo elegido. */
  puedeQuitar(indice: number): boolean {
    return this.ajusteHabilitado(indice);
  }

  // ── Edición ─────────────────────────────────────────────────────────────────
  onTipoChange(indice: number, valor: string | number | string[]): void {
    const tipo = String(valor ?? '');
    this.filas.update((lista) =>
      lista.map((e, i) => {
        if (i !== indice) return e;
        // Elegir o cambiar el tipo reinicia la confirmación; si se vacía, se limpian tipo, ajuste y monto ajustado.
        if (tipo === '') return { ...e, tipo: '', ajuste: this.anios.map(() => ''), confirmado: false };
        return { ...e, tipo, confirmado: false };
      }),
    );
  }

  onAjusteChange(indiceFila: number, indiceAnio: number, valor: string | number | string[]): void {
    // Formatea en vivo: agrupa miles con comas y conserva signo y decimales parciales mientras se escribe.
    const texto = this.formatearAjusteEnVivo(String(valor ?? ''));
    this.filas.update((lista) =>
      lista.map((e, i) => {
        if (i !== indiceFila) return e;
        const ajuste = e.ajuste.map((v, k) => (k === indiceAnio ? texto : v));
        // Al editar un monto, la fila vuelve a «sin confirmar» (el monto ajustado se oculta hasta re-confirmar).
        return { ...e, ajuste, confirmado: false };
      }),
    );
  }

  /** Al salir del campo, completa los decimales (77,000 → 77,000.00), como el formato de soles. */
  onAjusteBlur(indiceFila: number, indiceAnio: number): void {
    if (!this.ajusteHabilitado(indiceFila)) return;
    const n = this.parseAjuste(this.filas()[indiceFila].ajuste[indiceAnio]);
    const texto = n === null ? '' : this.formatoNumero(n);
    this.filas.update((lista) =>
      lista.map((e, i) => (i === indiceFila ? { ...e, ajuste: e.ajuste.map((v, k) => (k === indiceAnio ? texto : v)) } : e)),
    );
  }

  /** Clase de semaforización del ajuste de una celda: verde si es positivo, rojo si es negativo, nada si es 0/vacío. */
  signoAjuste(indiceFila: number, indiceAnio: number): 'eg-ajuste--pos' | 'eg-ajuste--neg' | '' {
    if (!this.ajusteHabilitado(indiceFila)) return '';
    const n = this.parseAjuste(this.filas()[indiceFila].ajuste[indiceAnio]);
    if (n === null || n === 0) return '';
    return n > 0 ? 'eg-ajuste--pos' : 'eg-ajuste--neg';
  }

  /** Check: confirma la fila (si tiene tipo). A partir de aquí se calcula y muestra el monto ajustado. */
  onConfirmar(indice: number): void {
    if (!this.puedeConfirmar(indice)) return;
    this.filas.update((lista) => lista.map((e, i) => (i === indice ? { ...e, confirmado: true } : e)));
  }

  /** X: limpia el tipo y los ajustes de la fila (conserva su clasificación) y oculta el monto ajustado. */
  onQuitar(indice: number): void {
    this.filas.update((lista) =>
      lista.map((e, i) => (i === indice ? { ...e, tipo: '', ajuste: this.anios.map(() => ''), confirmado: false } : e)),
    );
  }

  // ── Agregar variable (fila nueva con clasificación editable) ─────────────────
  /** Agrega una fila al final: Fuente, Categoría y Genérica son selects y la asignación arranca en 0. */
  agregarVariable(): void {
    this.filas.update((lista) => [
      ...lista,
      {
        esNueva: true,
        fuente: '',
        categoria: '',
        generica: '',
        asignacion: this.anios.map(() => 0),
        tipo: '',
        ajuste: this.anios.map(() => ''),
        confirmado: false,
      },
    ]);
  }

  /** Cambia un campo de clasificación de una fila agregada (fuente, categoría o genérica). */
  onClasificacionChange(indice: number, campo: 'fuente' | 'categoria' | 'generica', valor: string | number | string[]): void {
    const texto = String(valor ?? '');
    this.filas.update((lista) => lista.map((e, i) => (i === indice ? { ...e, [campo]: texto } : e)));
  }

  // ── Cálculo del monto ajustado ──────────────────────────────────────────────
  /**
   * Formatea el ajuste mientras se escribe: conserva el signo, agrupa los miles con comas y mantiene los decimales
   * parciales tal como se teclean (hasta 2). No completa los decimales todavía (eso ocurre al salir del campo).
   */
  private formatearAjusteEnVivo(texto: string): string {
    const negativo = texto.trimStart().startsWith('-');
    const limpio = texto.replace(/[^\d.]/g, '');
    const [enteroCrudo = '', ...resto] = limpio.split('.');
    const entero = enteroCrudo.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    let salida = entero;
    if (resto.length > 0) {
      const decimales = resto.join('').slice(0, 2);
      salida = `${entero || '0'}.${decimales}`;
    }
    if (salida === '') return negativo ? '-' : '';
    return (negativo ? '-' : '') + salida;
  }

  /** Número a texto con miles y 2 decimales (sin «S/»): 77000 → «77,000.00», -77000 → «-77,000.00». */
  private formatoNumero(valor: number): string {
    return valor.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  /** Convierte el texto del ajuste a número (admite signo, comas y espacios). Vacío/no numérico → `null`. */
  private parseAjuste(texto: string): number | null {
    const limpio = texto.replace(/[\s,]/g, '').replace(/^S\/?/i, '');
    if (limpio === '' || limpio === '-') return null;
    const n = Number(limpio);
    return Number.isFinite(n) ? n : null;
  }

  /** Monto ajustado de una celda: vacío salvo que la fila esté confirmada; entonces asignación + ajuste. */
  montoAjustadoTexto(indiceFila: number, indiceAnio: number): string {
    if (!this.filaConfirmada(indiceFila)) return '';
    const asignacion = this.filas()[indiceFila].asignacion[indiceAnio];
    const ajuste = this.parseAjuste(this.filas()[indiceFila].ajuste[indiceAnio]);
    return formatoMonto(montoAjustadoAnio(asignacion, ajuste));
  }

  // ── Totales (fila TOTAL) ────────────────────────────────────────────────────
  /** Totales de la asignación por año. */
  readonly totalesAsignacion = computed(() =>
    this.anios.map((_, i) => formatoMonto(totalColumna(this.filas().map((f) => f.asignacion[i])))),
  );

  /** Totales del ajuste por año: suma de lo ingresado (en blanco si ninguna fila aportó valor). */
  readonly totalesAjuste = computed(() => {
    const estados = this.filas();
    return this.anios.map((_, i) =>
      formatoMonto(totalColumna(estados.map((e) => this.parseAjuste(e.ajuste[i])))),
    );
  });

  /** Totales del monto ajustado por año: solo suma las filas confirmadas. */
  readonly totalesMontoAjustado = computed(() => {
    const estados = this.filas();
    return this.anios.map((_, i) =>
      formatoMonto(
        totalColumna(
          estados.map((e) =>
            e.confirmado ? montoAjustadoAnio(e.asignacion[i], this.parseAjuste(e.ajuste[i])) : null,
          ),
        ),
      ),
    );
  });
}
