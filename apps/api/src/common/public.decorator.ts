import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'bookme:public';

/** Opens a route to everyone. Without it the global guard asks for a session. */
export const Public = (): MethodDecorator & ClassDecorator => SetMetadata(IS_PUBLIC, true);
