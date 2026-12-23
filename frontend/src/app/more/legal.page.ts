import { Component, computed, inject, input } from '@angular/core';
import { SessionStore } from '../core/session.store';
import { Screen } from '../screen';

interface Block {
  title: string;
  text: string[];
}

const UPDATED = '23 de diciembre de 2026';

// Lo que cuenta esta página tiene que ser lo que hace la aplicación: si cambia una cosa, cambia la otra.
const PRIVACY: Block[] = [
  {
    title: 'Qué guardamos',
    text: [
      'De tu cuenta: tu usuario, tu correo cifrado y tu contraseña protegida, de forma que nadie puede leerla.',
      'De tu bebé: lo que tú escribes, como su nombre, sus fechas, las tomas, el sueño, los pañales, el peso, las citas y el inventario.',
    ],
  },
  {
    title: 'Las fotos no salen de tu dispositivo',
    text: ['Las fotos de los artículos se guardan solo en el navegador donde las añades. No las recibimos ni las vemos. Si borras los datos del navegador o cambias de móvil, se pierden.'],
  },
  {
    title: 'Si compartes el bebé',
    text: ['Puedes invitar a otra persona con un enlace. Verá y podrá cambiar todo lo apuntado y las citas, menos las fotos, y sabrá tu usuario. Envía el enlace solo a quien quieras darle ese acceso. Puedes dejar de compartir cuando quieras.'],
  },
  {
    title: 'Para qué lo usamos',
    text: [
      'Solo para que la aplicación funcione: enseñarte tus datos, y mandarte los códigos de registro y de contraseña.',
      'No hay publicidad ni vendemos datos. Las noticias por correo son opcionales y solo para quien las acepta al registrarse.',
    ],
  },
  {
    title: 'Quién más interviene',
    text: [
      'Estas empresas nos prestan el servicio técnico: Vercel (la web), Render (el servidor), Neon (la base de datos) y Brevo (los correos).',
      'Los tipos de letra se descargan de Google Fonts, que recibe la dirección IP de tu dispositivo al hacerlo.',
    ],
  },
  {
    title: 'Cookies',
    text: ['Usamos una sola cookie, necesaria para mantener tu sesión abierta 30 días. No sirve para seguirte por otras páginas.'],
  },
  {
    title: 'Cuánto tiempo',
    text: [
      'Mientras tengas la cuenta. Puedes corregir tus datos cuando quieras, y borrarlos todos desde el menú, en Borrar mi cuenta: desaparecen en el momento de la aplicación. Las copias de seguridad técnicas pueden tardar unos días más.',
      'Si compartes el inventario con otra persona, ella conserva lo compartido, también lo que apuntaste tú.',
    ],
  },
  {
    title: 'Tus derechos',
    text: ['Puedes acceder a tus datos, corregirlos, borrarlos, llevártelos u oponerte a su uso. Si crees que no los tratamos bien, puedes reclamar ante la Agencia Española de Protección de Datos (aepd.es).'],
  },
];

const TERMS: Block[] = [
  {
    title: 'Qué es',
    text: ['Mi bebé y yo es una aplicación para apuntar las cosas de tu bebé: su inventario, sus tomas, su sueño, sus pañales, su peso y sus citas.'],
  },
  {
    title: 'No sustituye al médico',
    text: ['La aplicación solo guarda lo que apuntas. No da consejos de salud ni valora si algo es normal. Ante cualquier duda, habla con tu pediatra; en una urgencia, llama al 112.'],
  },
  {
    title: 'Tu cuenta',
    text: ['La cuenta es para personas adultas. Guarda bien tu contraseña y apunta solo datos de tu bebé o de un bebé del que te encargas.'],
  },
  {
    title: 'Lo que esperamos de ti',
    text: ['No uses la aplicación para hacer daño, entrar en cuentas de otras personas ni sobrecargar el servicio. Podemos cerrar las cuentas que lo hagan.'],
  },
  {
    title: 'Funcionamiento',
    text: ['Hacemos lo posible por que todo funcione y no se pierda nada, pero puede haber cortes o errores. No uses la aplicación como único registro de algo importante.'],
  },
  {
    title: 'Cambios',
    text: ['Si cambiamos estos términos, lo verás en esta página con su nueva fecha. Puedes dejar de usar la aplicación y borrar tu cuenta cuando quieras.'],
  },
];

/** Privacidad y términos. Se leen con o sin cuenta. */
@Component({
  selector: 'app-legal',
  imports: [Screen],
  template: `
    <app-screen [heading]="privacy() ? 'Privacidad' : 'Términos de uso'" [back]="session.account() ? '/inicio' : '/registro'">
      <article class="flex flex-col gap-4 rounded-[20px] border border-[#f4d3d6] bg-white p-4 leading-relaxed">
        <p class="text-sm text-[#5f5866]">Última actualización: {{ updated }}</p>
        @for (block of blocks(); track block.title) {
          <section>
            <h2 class="font-titulo text-xl font-extrabold">{{ block.title }}</h2>
            @for (paragraph of block.text; track paragraph) {
              <p class="mt-1">{{ paragraph }}</p>
            }
          </section>
        }
      </article>
    </app-screen>
  `,
})
export class LegalPage {
  protected readonly session = inject(SessionStore);
  /** Llega de la ruta. */
  readonly page = input.required<'privacy' | 'terms'>();
  protected readonly updated = UPDATED;
  protected readonly privacy = computed(() => this.page() === 'privacy');
  protected readonly blocks = computed(() => (this.privacy() ? PRIVACY : TERMS));
}
