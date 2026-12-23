import { ChangeDetectionStrategy, Component, Input, computed, effect, output, signal } from '@angular/core';

import { ButtonComponent } from '../../../../../shared/ui/button/button.component';
import { MenuComponent, MenuItem } from '../../../../../shared/ui/menu/menu.component';
import { ListComponent, ListItem } from '../../../../../shared/ui/list/list.component';
import { TextFieldComponent, TextFieldOption } from '../../../../../shared/ui/text-field/text-field.component';
import { FormTableSearchComponent } from '../../../../../shared/components/form-table-search/form-table-search.component';
import { PaginationComponent } from '../../../../../shared/components/pagination/pagination.component';
import {
  CATEGORIAS_GASTO,
  CATEGORIAS_GASTO_ANEXO,
  ENTIDADES_PLIEGO,
  FUENTES_FINANCIAMIENTO_COD,
  OBJETOS_GASTO_COD,
  ESTRUCTURA_ANEXO_FILAS,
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
export interface FilaGrilla {
  /** `true` si la agregó el usuario: Fuente, Categoría y Genérica son selects editables y la asignación arranca en 0. */
  esNueva: boolean;
  /** Clasificador institucional (solo Anexo): código, entidad/pliego y unidad ejecutora. */
  codigoInst?: string;
  entidad?: string;
  unidadEjecutora?: string;
  /** Código de la fuente de financiamiento (solo Anexo). */
  fuenteCodigo?: string;
  /** Código del objeto del gasto (solo Anexo). */
  objetoCodigo?: string;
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
  /** Ajuste de la evaluación por año (lo registra el evaluador sobre lo que grabó el creador). */
  ajusteEval: string[];
  /** `true` tras confirmar la fila de evaluación: recién ahí se muestra su «Monto ajustado». */
  confirmadoEval: boolean;
  /** Ajuste de la aceptación por año (lo registra el aprobador sobre lo verificado y evaluado). */
  ajusteAcept: string[];
  /** `true` tras confirmar la fila de aceptación: recién ahí se muestra su «Monto ajustado de la aceptación». */
  confirmadoAcept: boolean;
}

/** Instantánea serializable de la grilla (ambos datasets) para persistir y restaurar la estructura grabada. */
export interface EstructuraGastosSnapshot {
  gastos: FilaGrilla[];
  anexo: FilaGrilla[];
}

/** Clona una fila (con sus arreglos) para no compartir referencias al restaurar desde lo guardado. */
function clonarFila(f: FilaGrilla): FilaGrilla {
  const anios = f.asignacion.length;
  // Datos grabados antes de la evaluación no traen `ajusteEval`/`confirmadoEval`: se normalizan a vacío.
  const ajusteEval = Array.from({ length: anios }, (_, i) => f.ajusteEval?.[i] ?? '');
  // Datos grabados antes de la aceptación no traen `ajusteAcept`/`confirmadoAcept`: se normalizan a vacío.
  const ajusteAcept = Array.from({ length: anios }, (_, i) => f.ajusteAcept?.[i] ?? '');
  return {
    ...f,
    asignacion: [...f.asignacion],
    ajuste: [...f.ajuste],
    ajusteEval,
    confirmadoEval: f.confirmadoEval ?? false,
    ajusteAcept,
    confirmadoAcept: f.confirmadoAcept ?? false,
  };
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
  imports: [ButtonComponent, FormTableSearchComponent, ListComponent, MenuComponent, PaginationComponent, TextFieldComponent],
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
     * El desplegable del «Tipo de modificación» (y de cualquier select de la grilla) se dibuja como overlay con
     * position fixed desde siaf-input, así que no lo recorta este contenedor: no hace falta tocar su overflow al abrir
     * el combo. Antes se cambiaba a overflow visible, lo que reseteaba scrollLeft y hacía que la grilla saltara al
     * inicio impidiendo elegir.
     */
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
  readonly listItems: ListItem[] = ESTRUCTURA_GASTOS_ARBOL.map((n) => ({
    id: n.id,
    title: n.label,
    icon: 'arrow_right',
    // «Anexo 2» aún no tiene estructura definida: se muestra pero no se puede seleccionar.
    disabled: n.id === 'anexo-2',
  }));
  /** Nodo activo del árbol (Gastos / Anexo 1). «Anexo 2» va deshabilitado hasta tener su estructura. */
  readonly nodoActivo = signal<string>('gastos');

  /** Vista activa: la grilla de Gastos o la de Anexo 1 (cambia columnas, datos y título). */
  readonly esAnexo = computed(() => this.nodoActivo() === 'anexo-1');

  /** Título sobre la grilla, según la vista. */
  readonly tituloGrilla = computed(() => (this.esAnexo() ? 'Registro de estructura de Anexo 1' : 'Registro de estructura de gastos'));

  /** Opciones de los selects de clasificación y de tipo de modificación. */
  readonly fuenteOptions: TextFieldOption[] = FUENTES_FINANCIAMIENTO.map((v) => ({ label: v, value: v }));
  readonly categoriaOptions: TextFieldOption[] = CATEGORIAS_GASTO.map((v) => ({ label: v, value: v }));
  readonly genericaOptions: TextFieldOption[] = GENERICAS_GASTO.map((v) => ({ label: v, value: v }));
  readonly tipoOptions: TextFieldOption[] = TIPOS_MODIFICACION.map((t) => ({ label: t, value: t }));

  /** Opciones de los selects de Anexo 1: Entidad/Pliego, Fuente y Objeto llevan código que se autocompleta. */
  readonly entidadPliegoOptions: TextFieldOption[] = ENTIDADES_PLIEGO.map((e) => ({ label: e.nombre, value: e.nombre }));
  readonly fuenteAnexoOptions: TextFieldOption[] = FUENTES_FINANCIAMIENTO_COD.map((f) => ({ label: f.nombre, value: f.nombre }));
  readonly categoriaAnexoOptions: TextFieldOption[] = CATEGORIAS_GASTO_ANEXO.map((v) => ({ label: v, value: v }));
  readonly objetoAnexoOptions: TextFieldOption[] = OBJETOS_GASTO_COD.map((o) => ({ label: o.nombre, value: o.nombre }));
  /** Unidad ejecutora: por ahora una sola opción disponible (se elige, no se autocompleta). */
  readonly unidadEjecutoraOptions: TextFieldOption[] = [
    { label: 'Ministerio de Vivienda, Construcción y Saneamiento - Administración General', value: 'Ministerio de Vivienda, Construcción y Saneamiento - Administración General' },
  ];

  /** `true` si hay al menos una fila confirmada (tipo + monto calculado): habilita «Grabar» en la pantalla. */
  readonly hayFilaCalculada = computed(
    () => this.filasGastos().some((f) => f.confirmado) || this.filasAnexo().some((f) => f.confirmado),
  );
  /** Avisa a la pantalla cuándo hay (o deja de haber) una fila calculada. */
  readonly calculado = output<boolean>();

  /**
   * `true` cuando la evaluación está completa: hay filas evaluables (las que el creador confirmó) y todas tienen su
   * ajuste de la evaluación confirmado. Habilita «Validar» en la pantalla del evaluador.
   */
  readonly evaluacionCompleta = computed(() => {
    const todas = [...this.filasGastos(), ...this.filasAnexo()];
    const evaluables = todas.filter((f) => f.confirmado || f.esNueva);
    return evaluables.length > 0 && evaluables.every((f) => f.confirmadoEval);
  });
  /** Avisa a la pantalla cuándo la evaluación está completa (para habilitar «Validar»). */
  readonly evaluado = output<boolean>();

  /**
   * `true` cuando la aceptación está completa: hay filas aceptables (las que el creador confirmó) y todas tienen su
   * ajuste de la aceptación confirmado. Habilita «Aceptar» en la pantalla del aprobador.
   */
  readonly aceptacionCompleta = computed(() => {
    const todas = [...this.filasGastos(), ...this.filasAnexo()];
    const aceptables = todas.filter((f) => f.confirmado || f.esNueva);
    return aceptables.length > 0 && aceptables.every((f) => f.confirmadoAcept);
  });
  /** Avisa a la pantalla cuándo la aceptación está completa (para habilitar «Aceptar»). */
  readonly aceptado = output<boolean>();

  /** Modo evaluador: agrega los grupos «Ajuste de la evaluación» y «Monto ajustado de la evaluación». */
  @Input() mostrarEvaluacion = false;
  /** Los campos de evaluación se pueden editar y confirmar (solo el evaluador, con el documento verificado). */
  @Input() evaluacionEditable = false;
  /** Modo aprobador: agrega los grupos «Ajuste de la aceptación» y «Monto ajustado de la aceptación». */
  @Input() mostrarAceptacion = false;
  /** Los campos de aceptación se pueden editar y confirmar (solo el aprobador, con el documento validado). */
  @Input() aceptacionEditable = false;
  /** Las columnas del creador (clasificación, tipo y ajuste de la entidad) se pueden editar. */
  @Input() creadorEditable = true;

  constructor() {
    // Mantiene a la pantalla al tanto del estado de cálculo de la grilla (para habilitar «Grabar»).
    effect(() => this.calculado.emit(this.hayFilaCalculada()));
    // Y del estado de la evaluación (para habilitar «Validar» del evaluador).
    effect(() => this.evaluado.emit(this.evaluacionCompleta()));
    // Y del estado de la aceptación (para habilitar «Aceptar» del aprobador).
    effect(() => this.aceptado.emit(this.aceptacionCompleta()));
  }

  /** Filas de Gastos: las del diseño más las que agregue el usuario. Cada una lleva su clasificación y su estado. */
  private readonly filasGastos = signal<FilaGrilla[]>(
    ESTRUCTURA_GASTOS_FILAS.map((f) => ({
      esNueva: false,
      fuente: f.fuente,
      categoria: f.categoria,
      generica: f.generica,
      asignacion: [...f.asignacion],
      tipo: '',
      ajuste: this.anios.map(() => ''),
      confirmado: false,
      ajusteEval: this.anios.map(() => ''),
      confirmadoEval: false,
      ajusteAcept: this.anios.map(() => ''),
      confirmadoAcept: false,
    })),
  );

  /** Filas de Anexo 1: añaden clasificador institucional y códigos; misma lógica editable que Gastos. */
  private readonly filasAnexo = signal<FilaGrilla[]>(
    ESTRUCTURA_ANEXO_FILAS.map((f) => ({
      esNueva: false,
      codigoInst: f.codigoInst,
      entidad: f.entidad,
      unidadEjecutora: f.unidadEjecutora,
      fuenteCodigo: f.fuenteCodigo,
      objetoCodigo: f.objetoCodigo,
      fuente: f.fuente,
      categoria: f.categoria,
      generica: f.objeto,
      asignacion: [...f.asignacion],
      tipo: '',
      ajuste: this.anios.map(() => ''),
      confirmado: false,
      ajusteEval: this.anios.map(() => ''),
      confirmadoEval: false,
      ajusteAcept: this.anios.map(() => ''),
      confirmadoAcept: false,
    })),
  );

  /** Instantánea de la grilla (ambos datasets) para que la pantalla la grabe en la solicitud. */
  snapshot(): EstructuraGastosSnapshot {
    return { gastos: this.filasGastos().map(clonarFila), anexo: this.filasAnexo().map(clonarFila) };
  }

  /** Restaura la grilla desde lo guardado en la solicitud (al abrir un documento ya grabado). */
  @Input() set estructuraInicial(valor: EstructuraGastosSnapshot | null | undefined) {
    if (!valor) return;
    if (valor.gastos?.length) this.filasGastos.set(valor.gastos.map(clonarFila));
    if (valor.anexo?.length) this.filasAnexo.set(valor.anexo.map(clonarFila));
  }

  /** Filas de la vista activa (Gastos o Anexo 1). */
  readonly filas = computed<FilaGrilla[]>(() => (this.esAnexo() ? this.filasAnexo() : this.filasGastos()));

  /** Aplica un cambio a las filas de la vista activa. */
  private actualizarFilas(fn: (lista: FilaGrilla[]) => FilaGrilla[]): void {
    const destino = this.esAnexo() ? this.filasAnexo : this.filasGastos;
    destino.update(fn);
  }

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

  /** Texto a mostrar en el campo de ajuste de un año: lo escrito si está habilitado; si no, «0.00». */
  ajusteTexto(indiceFila: number, indiceAnio: number): string {
    return this.ajusteHabilitado(indiceFila) ? this.filas()[indiceFila].ajuste[indiceAnio] : '0.00';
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
    this.actualizarFilas((lista) =>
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
    this.actualizarFilas((lista) =>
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
    this.actualizarFilas((lista) =>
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
    this.actualizarFilas((lista) => lista.map((e, i) => (i === indice ? { ...e, confirmado: true } : e)));
  }

  /** X: limpia el tipo y los ajustes de la fila (conserva su clasificación) y oculta el monto ajustado. */
  onQuitar(indice: number): void {
    this.actualizarFilas((lista) =>
      lista.map((e, i) => (i === indice ? { ...e, tipo: '', ajuste: this.anios.map(() => ''), confirmado: false } : e)),
    );
  }

  // ── Agregar variable (fila nueva con clasificación editable) ─────────────────
  /** Agrega una fila al final: Fuente, Categoría y Genérica son selects y la asignación arranca en 0. */
  agregarVariable(): void {
    const base: FilaGrilla = {
      esNueva: true,
      fuente: '',
      categoria: '',
      generica: '',
      asignacion: this.anios.map(() => 0),
      tipo: '',
      ajuste: this.anios.map(() => ''),
      confirmado: false,
      ajusteEval: this.anios.map(() => ''),
      confirmadoEval: false,
      ajusteAcept: this.anios.map(() => ''),
      confirmadoAcept: false,
    };
    // En Anexo 1 la fila nueva también estrena los campos del clasificador institucional y los códigos.
    const fila: FilaGrilla = this.esAnexo()
      ? { ...base, codigoInst: '', entidad: '', unidadEjecutora: '', fuenteCodigo: '', objetoCodigo: '' }
      : base;
    this.actualizarFilas((lista) => [...lista, fila]);
  }

  /** Campos editables de una fila agregada (clasificación de Gastos o de Anexo 1). */
  onClasificacionChange(
    indice: number,
    campo: 'fuente' | 'categoria' | 'generica' | 'codigoInst' | 'entidad' | 'unidadEjecutora' | 'fuenteCodigo' | 'objetoCodigo',
    valor: string | number | string[],
  ): void {
    const texto = String(valor ?? '');
    this.actualizarFilas((lista) =>
      lista.map((e, i) => {
        if (i !== indice) return e;
        const fila: FilaGrilla = { ...e, [campo]: texto };
        // En Anexo 1, elegir la descripción autocompleta su código.
        if (this.esAnexo()) {
          if (campo === 'entidad') {
            // Solo se autocompleta el código institucional; la unidad ejecutora se elige aparte.
            fila.codigoInst = ENTIDADES_PLIEGO.find((x) => x.nombre === texto)?.codigo ?? '';
          } else if (campo === 'fuente') {
            fila.fuenteCodigo = FUENTES_FINANCIAMIENTO_COD.find((x) => x.nombre === texto)?.codigo ?? '';
          } else if (campo === 'generica') {
            fila.objetoCodigo = OBJETOS_GASTO_COD.find((x) => x.nombre === texto)?.codigo ?? '';
          }
        }
        return fila;
      }),
    );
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

  /** Total de una columna de ajuste (sin «S/»); `null` se muestra vacío. */
  private formatoAjusteTotal(valor: number | null): string {
    return valor === null ? '' : this.formatoNumero(valor);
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
      this.formatoAjusteTotal(totalColumna(estados.map((e) => this.parseAjuste(e.ajuste[i])))),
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

  // ── Evaluación (columnas del evaluador: ajuste y monto ajustado de la evaluación) ───────────
  /** Clasificación editable (selects) solo si la fila la agregó el usuario y el creador puede editar. */
  clasifEditable(fila: FilaGrilla): boolean {
    return this.creadorEditable && fila.esNueva;
  }

  /**
   * La fila admite evaluación/aceptación cuando el creador la confirmó (tiene monto ajustado) o es una cadena nueva
   * agregada: una cadena nueva se evalúa y acepta aunque el creador no la haya confirmado todavía.
   */
  filaEvaluable(indice: number): boolean {
    const fila = this.filas()[indice];
    return fila.confirmado || fila.esNueva;
  }

  /** El ajuste de la evaluación se puede EDITAR solo si el evaluador está activo y la fila es evaluable. */
  ajusteEvalHabilitado(indice: number): boolean {
    return this.evaluacionEditable && this.filaEvaluable(indice);
  }

  /** Texto del ajuste de la evaluación de un año: el valor guardado si la fila es evaluable; si no, «0.00». */
  ajusteEvalTexto(indiceFila: number, indiceAnio: number): string {
    return this.filaEvaluable(indiceFila) ? this.filas()[indiceFila].ajusteEval[indiceAnio] : '0.00';
  }

  filaConfirmadaEval(indice: number): boolean {
    return this.filas()[indice].confirmadoEval;
  }

  /** Se puede confirmar/limpiar la evaluación cuando su ajuste está habilitado. */
  puedeConfirmarEval(indice: number): boolean {
    return this.ajusteEvalHabilitado(indice);
  }

  onAjusteEvalChange(indiceFila: number, indiceAnio: number, valor: string | number | string[]): void {
    const texto = this.formatearAjusteEnVivo(String(valor ?? ''));
    this.actualizarFilas((lista) =>
      lista.map((e, i) => {
        if (i !== indiceFila) return e;
        const ajusteEval = e.ajusteEval.map((v, k) => (k === indiceAnio ? texto : v));
        return { ...e, ajusteEval, confirmadoEval: false };
      }),
    );
  }

  onAjusteEvalBlur(indiceFila: number, indiceAnio: number): void {
    if (!this.ajusteEvalHabilitado(indiceFila)) return;
    const n = this.parseAjuste(this.filas()[indiceFila].ajusteEval[indiceAnio]);
    const texto = n === null ? '' : this.formatoNumero(n);
    this.actualizarFilas((lista) =>
      lista.map((e, i) => (i === indiceFila ? { ...e, ajusteEval: e.ajusteEval.map((v, k) => (k === indiceAnio ? texto : v)) } : e)),
    );
  }

  signoAjusteEval(indiceFila: number, indiceAnio: number): 'eg-ajuste--pos' | 'eg-ajuste--neg' | '' {
    if (!this.filaEvaluable(indiceFila)) return '';
    const n = this.parseAjuste(this.filas()[indiceFila].ajusteEval[indiceAnio]);
    if (n === null || n === 0) return '';
    return n > 0 ? 'eg-ajuste--pos' : 'eg-ajuste--neg';
  }

  onConfirmarEval(indice: number): void {
    if (!this.puedeConfirmarEval(indice)) return;
    this.actualizarFilas((lista) => lista.map((e, i) => (i === indice ? { ...e, confirmadoEval: true } : e)));
  }

  onQuitarEval(indice: number): void {
    this.actualizarFilas((lista) =>
      lista.map((e, i) => (i === indice ? { ...e, ajusteEval: this.anios.map(() => ''), confirmadoEval: false } : e)),
    );
  }

  // ── Menú ⋮ del grupo «Ajuste de la evaluación» (solo el evaluador) ───────────
  /** Opciones del menú ⋮ del grupo: copiar el ajuste del creador (los tres años) o limpiar todos los años. */
  readonly opcionesEval: MenuItem[] = [
    { label: 'Copiar monto ajustado de la entidad/pliego', value: 'copiar', icon: 'content_copy' },
    { label: 'Limpiar año', value: 'limpiar', icon: 'clear' },
  ];
  /** Menú ⋮ abierto: su posición en pantalla (overlay fijo para que el scroll no lo recorte). */
  readonly menuEval = signal<{ left: number; top: number } | null>(null);

  abrirMenuEval(event: MouseEvent): void {
    const boton = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const ancho = 280;
    const left = Math.max(8, Math.min(boton.left, (document.documentElement.clientWidth || window.innerWidth) - ancho - 8));
    this.menuEval.set({ left, top: boton.bottom + 4 });
  }

  onOpcionEval(valor: string): void {
    if (valor === 'copiar') this.copiarAjusteEntidad();
    else if (valor === 'limpiar') this.limpiarEvaluacion();
    this.menuEval.set(null);
  }

  /** Copia a «Ajuste de la evaluación» el ajuste que puso el creador en los tres años, en las filas evaluables. */
  private copiarAjusteEntidad(): void {
    this.actualizarFilas((lista) =>
      lista.map((e) => (e.confirmado || e.esNueva ? { ...e, ajusteEval: [...e.ajuste], confirmadoEval: false } : e)),
    );
  }

  /** Limpia el «Ajuste de la evaluación» de los tres años en las filas evaluables. */
  private limpiarEvaluacion(): void {
    this.actualizarFilas((lista) =>
      lista.map((e) => (e.confirmado || e.esNueva ? { ...e, ajusteEval: this.anios.map(() => ''), confirmadoEval: false } : e)),
    );
  }

  /**
   * Monto ajustado de la evaluación de una celda: vacío salvo que la evaluación esté confirmada; entonces parte de la
   * asignación presupuestaria (la misma columna que usa el creador) y le suma el ajuste de la evaluación.
   */
  montoAjustadoEvalTexto(indiceFila: number, indiceAnio: number): string {
    const fila = this.filas()[indiceFila];
    if (!fila.confirmadoEval) return '';
    const evalAjuste = this.parseAjuste(fila.ajusteEval[indiceAnio]);
    return formatoMonto(montoAjustadoAnio(fila.asignacion[indiceAnio], evalAjuste));
  }

  /** Totales del ajuste de la evaluación por año. */
  readonly totalesAjusteEval = computed(() => {
    const estados = this.filas();
    return this.anios.map((_, i) => this.formatoAjusteTotal(totalColumna(estados.map((e) => this.parseAjuste(e.ajusteEval[i])))));
  });

  /** Totales del monto ajustado de la evaluación por año: solo las filas con evaluación confirmada. */
  readonly totalesMontoAjustadoEval = computed(() => {
    const estados = this.filas();
    return this.anios.map((_, i) =>
      formatoMonto(
        totalColumna(
          estados.map((e) =>
            e.confirmadoEval ? montoAjustadoAnio(e.asignacion[i], this.parseAjuste(e.ajusteEval[i])) : null,
          ),
        ),
      ),
    );
  });

  // ── Aceptación (columnas del aprobador: ajuste y monto ajustado de la aceptación) ───────────
  /** El ajuste de la aceptación se puede EDITAR solo si el aprobador está activo y la fila es aceptable (creador la confirmó). */
  ajusteAceptHabilitado(indice: number): boolean {
    return this.aceptacionEditable && this.filaEvaluable(indice);
  }

  /** Texto del ajuste de la aceptación de un año: el valor guardado si la fila es aceptable; si no, «0.00». */
  ajusteAceptTexto(indiceFila: number, indiceAnio: number): string {
    return this.filaEvaluable(indiceFila) ? this.filas()[indiceFila].ajusteAcept[indiceAnio] : '0.00';
  }

  filaConfirmadaAcept(indice: number): boolean {
    return this.filas()[indice].confirmadoAcept;
  }

  /** Se puede confirmar/limpiar la aceptación cuando su ajuste está habilitado. */
  puedeConfirmarAcept(indice: number): boolean {
    return this.ajusteAceptHabilitado(indice);
  }

  onAjusteAceptChange(indiceFila: number, indiceAnio: number, valor: string | number | string[]): void {
    const texto = this.formatearAjusteEnVivo(String(valor ?? ''));
    this.actualizarFilas((lista) =>
      lista.map((e, i) => {
        if (i !== indiceFila) return e;
        const ajusteAcept = e.ajusteAcept.map((v, k) => (k === indiceAnio ? texto : v));
        return { ...e, ajusteAcept, confirmadoAcept: false };
      }),
    );
  }

  onAjusteAceptBlur(indiceFila: number, indiceAnio: number): void {
    if (!this.ajusteAceptHabilitado(indiceFila)) return;
    const n = this.parseAjuste(this.filas()[indiceFila].ajusteAcept[indiceAnio]);
    const texto = n === null ? '' : this.formatoNumero(n);
    this.actualizarFilas((lista) =>
      lista.map((e, i) => (i === indiceFila ? { ...e, ajusteAcept: e.ajusteAcept.map((v, k) => (k === indiceAnio ? texto : v)) } : e)),
    );
  }

  signoAjusteAcept(indiceFila: number, indiceAnio: number): 'eg-ajuste--pos' | 'eg-ajuste--neg' | '' {
    if (!this.filaEvaluable(indiceFila)) return '';
    const n = this.parseAjuste(this.filas()[indiceFila].ajusteAcept[indiceAnio]);
    if (n === null || n === 0) return '';
    return n > 0 ? 'eg-ajuste--pos' : 'eg-ajuste--neg';
  }

  onConfirmarAcept(indice: number): void {
    if (!this.puedeConfirmarAcept(indice)) return;
    this.actualizarFilas((lista) => lista.map((e, i) => (i === indice ? { ...e, confirmadoAcept: true } : e)));
  }

  onQuitarAcept(indice: number): void {
    this.actualizarFilas((lista) =>
      lista.map((e, i) => (i === indice ? { ...e, ajusteAcept: this.anios.map(() => ''), confirmadoAcept: false } : e)),
    );
  }

  /**
   * Monto ajustado de la aceptación de una celda: vacío salvo que la aceptación esté confirmada; entonces parte de la
   * asignación presupuestaria (la misma columna que usan el creador y el evaluador) y le suma el ajuste de la aceptación.
   */
  montoAjustadoAceptTexto(indiceFila: number, indiceAnio: number): string {
    const fila = this.filas()[indiceFila];
    if (!fila.confirmadoAcept) return '';
    const aceptAjuste = this.parseAjuste(fila.ajusteAcept[indiceAnio]);
    return formatoMonto(montoAjustadoAnio(fila.asignacion[indiceAnio], aceptAjuste));
  }

  /** Totales del ajuste de la aceptación por año. */
  readonly totalesAjusteAcept = computed(() => {
    const estados = this.filas();
    return this.anios.map((_, i) => this.formatoAjusteTotal(totalColumna(estados.map((e) => this.parseAjuste(e.ajusteAcept[i])))));
  });

  /** Totales del monto ajustado de la aceptación por año: solo las filas con aceptación confirmada. */
  readonly totalesMontoAjustadoAcept = computed(() => {
    const estados = this.filas();
    return this.anios.map((_, i) =>
      formatoMonto(
        totalColumna(
          estados.map((e) =>
            e.confirmadoAcept ? montoAjustadoAnio(e.asignacion[i], this.parseAjuste(e.ajusteAcept[i])) : null,
          ),
        ),
      ),
    );
  });

  // ── Menú ⋮ del grupo «Ajuste de la aceptación» (solo el aprobador) ───────────
  /** Opciones del menú ⋮: copiar el ajuste que puso el creador (entidad/pliego) o el que puso el evaluador (evaluación). */
  readonly opcionesAcept: MenuItem[] = [
    { label: 'Copiar ajuste de la entidad/pliego', value: 'copiar-creador', icon: 'content_copy' },
    { label: 'Copiar ajuste de la evaluación', value: 'copiar-evaluador', icon: 'content_copy' },
  ];
  /** Menú ⋮ abierto: su posición en pantalla (overlay fijo para que el scroll no lo recorte). */
  readonly menuAcept = signal<{ left: number; top: number } | null>(null);

  abrirMenuAcept(event: MouseEvent): void {
    const boton = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const ancho = 280;
    const left = Math.max(8, Math.min(boton.left, (document.documentElement.clientWidth || window.innerWidth) - ancho - 8));
    this.menuAcept.set({ left, top: boton.bottom + 4 });
  }

  onOpcionAcept(valor: string): void {
    if (valor === 'copiar-creador') this.copiarAjusteDesde('ajuste');
    else if (valor === 'copiar-evaluador') this.copiarAjusteDesde('ajusteEval');
    this.menuAcept.set(null);
  }

  /** Copia a «Ajuste de la aceptación» el ajuste del origen elegido (el del creador o el del evaluador), en las filas aceptables. */
  private copiarAjusteDesde(origen: 'ajuste' | 'ajusteEval'): void {
    this.actualizarFilas((lista) =>
      lista.map((e) => (e.confirmado || e.esNueva ? { ...e, ajusteAcept: [...e[origen]], confirmadoAcept: false } : e)),
    );
  }
}
