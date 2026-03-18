import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';

@Index('UQ_user_file_active', ['user_id', 'file_name'], {
  unique: true,
  where: '"deleted_at" IS NULL',
})
@Index('IDX_file_hash', ['file_hash'])
@Index('IDX_user_files', ['user_id', 'deleted_at'])
@Entity('files')
export class UserFile {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'int' })
  user_id!: number;

  @Column({ type: 'varchar', length: 255 })
  file_name!: string;

  @Column({
    type: 'bigint',
    transformer: { to: (v: number) => v, from: (v: string) => Number(v) },
  })
  file_size!: number;

  @Column({ type: 'varchar', length: 64 })
  file_hash!: string;

  @Column({ type: 'varchar', length: 1024 })
  file_path!: string;

  @Column({ type: 'timestamptz', default: () => 'NOW()' })
  upload_time!: Date;

  @Column({ type: 'timestamptz', nullable: true, default: null })
  deleted_at!: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at!: Date;

  @ManyToOne(() => User, (user) => user.files)
  @JoinColumn({ name: 'user_id' })
  user!: User;
}
