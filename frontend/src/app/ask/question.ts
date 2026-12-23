import { IconName } from './icon';

export interface Option {
  label: string;
  act: () => unknown;
  /** No se puede deshacer: va en rojo y nunca es la respuesta destacada. */
  danger?: boolean;
}

export interface TextField {
  placeholder: string;
  value: string;
  set: (value: string) => void;
  type?: string;
  autocomplete?: string;
  inputmode?: string;
  max?: number;
  /** El usuario al que pertenece la contraseña, para que el navegador sepa cuál guardar o rellenar. */
  username?: string;
}

export interface Row {
  id: number | string;
  title: string;
  detail?: string;
  photo?: string;
  on?: boolean;
  pick?: () => void;
}

/** Lo que enseña una pantalla: una pregunta y tres respuestas como mucho. La última es la más probable. */
export interface Question {
  title: string;
  question: string;
  options: Option[];
  note?: string;
  /** Ninguna respuesta se destaca. Para lo que no debemos empujar, como recibir correos. */
  equal?: boolean;
  icon?: IconName;
  logo?: boolean;
  /** Un valor grande que se ajusta con menos y más. */
  value?: string;
  less?: () => void;
  more?: () => void;
  field?: TextField;
  /** Una sola cosa por la que se pregunta, dentro de un repaso. */
  item?: string;
  left?: string;
  progress?: number;
  image?: string;
  rows?: Row[];
}
