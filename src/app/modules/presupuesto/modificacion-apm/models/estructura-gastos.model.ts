/**
 * Datos de la «Estructura de gastos» del formulario de Modificación de la APM.
 *
 * El arquetipo es una maqueta: estas filas y años son fijos (los del diseño de Figma) y no se persisten. Lo único que
 * la pantalla calcula a partir de ellos son las columnas derivadas (el «Monto ajustado» por año y la fila TOTAL); por
 * eso los montos viven aquí como números y no como texto ya formateado.
 */

/** Años de la ventana multianual que muestran las columnas de montos. */
export const ESTRUCTURA_GASTOS_ANIOS = [2027, 2028, 2029] as const;

/** Una fila de la estructura: la clasificación y sus montos por año (asignación y ajuste). */
export interface EstructuraGastoFila {
  /** Clasificador / fuente de financiamiento, p. ej. «1. Recursos ordinarios». */
  fuente: string;
  /** Categoría del gasto, p. ej. «5. Gastos corrientes». */
  categoria: string;
  /** Clasificador objeto del gasto / genérica, p. ej. «1. Personal y obligaciones sociales». */
  generica: string;
  /** Asignación presupuestaria por año (mismo orden que `ESTRUCTURA_GASTOS_ANIOS`). */
  asignacion: readonly number[];
}

/** Nodo del árbol lateral (Gastos / Anexos) de la estructura. */
export interface EstructuraGastoNodo {
  id: string;
  label: string;
}

/**
 * Catálogos de las tres columnas de clasificación. Solo se usan en las filas que el usuario agrega con «Agregar
 * Variable» (ahí Fuente, Categoría y Genérica son selects); las filas del diseño ya traen estos valores fijos.
 */
export const FUENTES_FINANCIAMIENTO = [
  '1. Recursos ordinarios',
  '2. Recursos directamente recaudados',
  '3. Recursos por operaciones oficiales de crédito',
  '4. Donaciones y transferencias',
  '5. Recursos determinados',
] as const;

export const CATEGORIAS_GASTO = ['5. Gastos corrientes', '6. Gastos de capital', '7. Servicio de la deuda'] as const;

export const GENERICAS_GASTO = [
  '1. Personal y obligaciones sociales',
  '2. Pensiones y otras prestaciones sociales',
  '3. Bienes y servicios',
  '4. Donaciones y transferencias',
  '5. Otros gastos',
  '6. Adquisición de activos no financieros',
  '7. Adquisición de activos financieros',
  '8. Servicio de la deuda pública',
] as const;

/** Tipos de modificación del dropdown (los del diseño). */
export const TIPOS_MODIFICACION = [
  '1. Redistribución en la misma fuente',
  '2. Redistribución entre fuentes diferentes a RO',
  '3. Reducción del techo',
  '4. Repriorización',
] as const;

/** Árbol lateral del diseño: Gastos (activo) y dos anexos. */
export const ESTRUCTURA_GASTOS_ARBOL: EstructuraGastoNodo[] = [
  { id: 'gastos', label: 'Gastos' },
  { id: 'anexo-1', label: 'Anexo 1' },
  { id: 'anexo-2', label: 'Anexo 2' },
];

/** Filas de ejemplo del diseño (Gastos). */
export const ESTRUCTURA_GASTOS_FILAS: EstructuraGastoFila[] = [
  { fuente: '1. Recursos ordinarios', categoria: '5. Gastos corrientes', generica: '1. Personal y obligaciones sociales', asignacion: [183_115_348, 183_313_009, 184_043_956] },
  { fuente: '1. Recursos ordinarios', categoria: '5. Gastos corrientes', generica: '2. Pensiones y otras prestaciones sociales', asignacion: [1_501_030, 1_501_030, 1_501_030] },
  { fuente: '1. Recursos ordinarios', categoria: '5. Gastos corrientes', generica: '3. Bienes y servicios', asignacion: [165_642_053, 165_642_053, 165_642_053] },
  { fuente: '1. Recursos ordinarios', categoria: '5. Gastos corrientes', generica: '4. Donaciones y transferencias', asignacion: [147_977_758, 147_977_758, 147_977_758] },
  { fuente: '1. Recursos ordinarios', categoria: '5. Gastos corrientes', generica: '5. Otros gastos', asignacion: [374_077_456, 374_077_456, 374_077_456] },
  { fuente: '2. Recursos directamente recaudados', categoria: '5. Gastos corrientes', generica: '1. Personal y obligaciones sociales', asignacion: [376_707, 378_707, 379_707] },
  { fuente: '2. Recursos directamente recaudados', categoria: '5. Gastos corrientes', generica: '3. Bienes y servicios', asignacion: [20_881_995, 20_864_881, 20_867_381] },
];

/**
 * Monto ajustado de un año: asignación + ajuste de la entidad. El ajuste lleva su propio signo (el que escribe el
 * usuario: un valor negativo reduce), por eso no se deduce del tipo de modificación. Se usa al confirmar la fila.
 */
export function montoAjustadoAnio(asignacion: number, ajuste: number | null): number {
  return asignacion + (ajuste ?? 0);
}

/** Suma de una columna de montos por año; devuelve `null` si ninguna fila aporta valor (columna en blanco). */
export function totalColumna(valores: readonly (number | null)[]): number | null {
  const presentes = valores.filter((v): v is number => v !== null);
  return presentes.length ? presentes.reduce((acc, v) => acc + v, 0) : null;
}

/** Formatea un monto como «S/ 1,234.00» (es-PE). `null` se muestra vacío. */
export function formatoMonto(valor: number | null): string {
  if (valor === null) return '';
  return `S/ ${valor.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
