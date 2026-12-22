import type { PerfilItem } from '../core/api/auth-api.service';

/**
 * Usuarios de demostración del taller. Entran con su DNI y la contraseña común.
 *
 * - Juan (creador) administra catálogos y tipos de documento del proceso.
 * - Luis (aprobador) aprueba, observa o rechaza lo verificado.
 * - Pedro y Ana (visualizador de consultas - Profesional / Entidad) ven únicamente «Consultas de la generación de reporte APM».
 * - Carla tiene los dos perfiles: sirve para mostrar el cambio de perfil desde el menú del usuario.
 *
 * Son datos de ejemplo: no hay contraseñas reales ni se validan contra un servidor.
 */
export const CONTRASENA_DEMO = 'Taller2026*';

export interface UsuarioDemo {
  id: string;
  dni: string;
  email: string;
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string;
  /** Qué muestra en el panel de usuarios del login. */
  descripcion: string;
  perfiles: PerfilItem[];
}

const ENTIDAD = {
  entidad: 'Ministerio de Economía y Finanzas',
  entidadId: 'ent-mef',
  entidadCodigo: '0001',
  entidadSiglas: 'MEF',
  ue: null,
  ueId: null,
  ueSiglas: null,
  unidad: 'Oficina General de Administración',
  unidadSigla: 'OGA',
  unidadId: 'uo-oga',
  procedimiento: 'Registro de cuentas bancarias',
  procedimientoCodigo: 'RCB',
  nivelAmbito: 'PLIEGO' as const,
  entidadAmbitoId: 'amb-gn',
  entidadAmbitoCodigo: 'GN',
};

function perfil(
  id: string,
  rolCodigo: 'CREADOR' | 'CONFIGURADOR' | 'APROBADOR' | 'EVALUADOR' | 'VISUALIZADOR_CONSULTAS',
  rol: string,
  perfilFuncional: string,
): PerfilItem {
  return { id, ...ENTIDAD, rol, rolCodigo, perfilFuncional };
}

export const USUARIOS_DEMO: UsuarioDemo[] = [
  {
    id: 'usr-juan',
    dni: '11111111',
    email: 'juan.doe@taller.pe',
    nombres: 'Juan Doe',
    apellidoPaterno: 'Perez',
    apellidoMaterno: 'Perez',
    descripcion: 'Creador: administra catálogos y tipos de documento',
    // Taller: perfiles transversales de ejemplo para intercambiar de rol sin cerrar sesión.
    perfiles: [
      perfil('perfil-juan-configurador', 'CONFIGURADOR', 'Creador', 'Creador del proceso'),
      perfil('perfil-juan-profesional', 'VISUALIZADOR_CONSULTAS', 'Rol visualizador de consultas - Profesional', 'Profesional visualizador de consultas'),
      perfil('perfil-juan-entidad', 'VISUALIZADOR_CONSULTAS', 'Rol visualizador de consultas - Entidad', 'Entidad visualizador de consultas'),
    ],
  },
  {
    id: 'usr-luis',
    dni: '22222222',
    email: 'luis.ramirez@taller.pe',
    nombres: 'Luis',
    apellidoPaterno: 'Ramírez',
    apellidoMaterno: 'Soto',
    descripcion: 'Aprobador: aprueba, observa o rechaza',
    perfiles: [perfil('perfil-luis-aprobador', 'APROBADOR', 'Aprobador', 'Aprobador de cuentas bancarias')],
  },
  {
    id: 'usr-dennis',
    dni: '66666666',
    email: 'dennis.fernandez@taller.pe',
    nombres: 'Dennis',
    apellidoPaterno: 'Fernández',
    apellidoMaterno: 'Bances',
    descripcion: 'Evaluador: valida u observa lo verificado',
    perfiles: [perfil('perfil-dennis-evaluador', 'EVALUADOR', 'Evaluador', 'Evaluador de la modificación de la APM')],
  },
  {
    id: 'usr-cesar',
    dni: '77777777',
    email: 'cesar.rosario@taller.pe',
    nombres: 'Cesar',
    apellidoPaterno: 'Rosario',
    apellidoMaterno: '',
    descripcion: 'Aprobador: aprueba, observa o rechaza',
    perfiles: [perfil('perfil-cesar-aprobador', 'APROBADOR', 'Aprobador', 'Aprobador de la modificación de la APM')],
  },
  {
    id: 'usr-pedro',
    dni: '44444444',
    email: 'pedro.vega@taller.pe',
    nombres: 'Pedro',
    apellidoPaterno: 'Vega',
    apellidoMaterno: 'Luna',
    descripcion: 'Visualizador de consultas - Profesional',
    // Taller: perfiles transversales de ejemplo para intercambiar de rol sin cerrar sesión.
    perfiles: [
      perfil('perfil-pedro-profesional', 'VISUALIZADOR_CONSULTAS', 'Rol visualizador de consultas - Profesional', 'Profesional visualizador de consultas'),
      perfil('perfil-pedro-entidad', 'VISUALIZADOR_CONSULTAS', 'Rol visualizador de consultas - Entidad', 'Entidad visualizador de consultas'),
      perfil('perfil-pedro-creador', 'CONFIGURADOR', 'Creador', 'Creador del proceso'),
    ],
  },
  {
    id: 'usr-ana',
    dni: '55555555',
    email: 'ana.torres@taller.pe',
    nombres: 'Ana',
    apellidoPaterno: 'Torres',
    apellidoMaterno: 'Ríos',
    descripcion: 'Visualizador de consultas - Entidad',
    // Taller: perfiles transversales de ejemplo para intercambiar de rol sin cerrar sesión.
    perfiles: [
      perfil('perfil-ana-entidad', 'VISUALIZADOR_CONSULTAS', 'Rol visualizador de consultas - Entidad', 'Entidad visualizador de consultas'),
      perfil('perfil-ana-profesional', 'VISUALIZADOR_CONSULTAS', 'Rol visualizador de consultas - Profesional', 'Profesional visualizador de consultas'),
      perfil('perfil-ana-creador', 'CONFIGURADOR', 'Creador', 'Creador del proceso'),
    ],
  },
  {
    id: 'usr-carla',
    dni: '33333333',
    email: 'carla.mendoza@taller.pe',
    nombres: 'Carla',
    apellidoPaterno: 'Mendoza',
    apellidoMaterno: 'Ríos',
    descripcion: 'Dos perfiles: creador y aprobador (cambia de perfil)',
    perfiles: [
      perfil('perfil-carla-creador', 'CREADOR', 'Creador', 'Operador de cuentas bancarias'),
      perfil('perfil-carla-aprobador', 'APROBADOR', 'Aprobador', 'Aprobador de cuentas bancarias'),
    ],
  },
];

export function buscarUsuarioPorPerfil(perfilId: string): { usuario: UsuarioDemo; perfil: PerfilItem } | null {
  for (const usuario of USUARIOS_DEMO) {
    const encontrado = usuario.perfiles.find((p) => p.id === perfilId);
    if (encontrado) return { usuario, perfil: encontrado };
  }
  return null;
}
