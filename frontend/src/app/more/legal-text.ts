import { Component, computed, input } from '@angular/core';

interface Block {
  title: string;
  text: string[];
}

const UPDATED = '25 de diciembre de 2026';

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
    title: 'Las contracciones, tampoco',
    text: ['Lo que apuntas en el contador de contracciones se guarda solo en este dispositivo. No lo recibimos ni lo ve la persona con la que compartes el bebé. Lo puedes borrar allí mismo, y se borra al borrar tu cuenta desde este dispositivo.'],
  },
  {
    title: 'Si compartes el bebé',
    text: ['Puedes invitar a otra persona con un enlace. Verá y podrá cambiar todo lo apuntado y las citas, menos las fotos y las contracciones, y sabrá tu usuario. Envía el enlace solo a quien quieras darle ese acceso. Puedes dejar de compartir cuando quieras.'],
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
    text: ['Usamos una sola cookie, necesaria para mantener tu sesión abierta 30 días. No sirve para seguirte por otras páginas.', 'Además, tu dispositivo recuerda con qué mano usas la aplicación. Ese dato no nos llega.'],
  },
  {
    title: 'Cuánto tiempo',
    text: [
      'Mientras tengas la cuenta. Puedes corregir tus datos cuando quieras, y borrarlos todos desde Más, en Borrar mi cuenta: desaparecen en el momento de la aplicación. Las copias de seguridad técnicas pueden tardar unos días más.',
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
    text: ['La aplicación guarda lo que apuntas. No hace diagnósticos ni valora si algo es normal. Ante cualquier duda, habla con tu matrona, tu ginecólogo o tu pediatra; en una urgencia, llama al 112.',
      'El contador de contracciones compara lo que apuntas con las pautas generales de varios servicios de salud. Puede equivocarse o no avisar: si te preocupa algo, llama aunque la aplicación no diga nada.'],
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

/** El texto de la privacidad o de los términos. */
@Component({
  selector: 'app-legal-text',
  template: `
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
  `,
  host: { class: 'block pb-2' },
})
export class LegalText {
  readonly page = input.required<'privacy' | 'terms'>();
  protected readonly updated = UPDATED;
  protected readonly blocks = computed(() => (this.page() === 'privacy' ? PRIVACY : TERMS));
}
