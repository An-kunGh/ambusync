/*==============================================================*/
/* DBMS name:      PostgreSQL 9.x                               */
/* Created on:     19/12/2026 13:27:46                          */
/*==============================================================*/


drop index MELEWATI_FK;

drop index HALTE_PK;

drop table HALTE;

drop index KARTU_PK;

drop table KARTU;

drop index KORIDOR_PK;

drop table KORIDOR;

drop index MELAKUKAN_FK;

drop index DICATAT_DI_FK;

drop index TAP_PK;

drop table TAP;

drop index USERS_PK;

drop table USERS;

/*==============================================================*/
/* Table: HALTE                                                 */
/*==============================================================*/
create table HALTE (
   ID_HALTE             CHAR(6)              not null,
   ID_KORIDOR           CHAR(6)              not null,
   NAMA_HALTE           VARCHAR(100)         not null,
   constraint PK_HALTE primary key (ID_HALTE)
);

/*==============================================================*/
/* Index: HALTE_PK                                              */
/*==============================================================*/
create unique index HALTE_PK on HALTE (
ID_HALTE
);

/*==============================================================*/
/* Index: MELEWATI_FK                                           */
/*==============================================================*/
create  index MELEWATI_FK on HALTE (
ID_KORIDOR
);

/*==============================================================*/
/* Table: KARTU                                                 */
/*==============================================================*/
create table KARTU (
   ID_KARTU             CHAR(6)              not null,
   SALDO                NUMERIC(12,2)        null,
   constraint PK_KARTU primary key (ID_KARTU)
);

/*==============================================================*/
/* Index: KARTU_PK                                              */
/*==============================================================*/
create unique index KARTU_PK on KARTU (
ID_KARTU
);

/*==============================================================*/
/* Table: KORIDOR                                               */
/*==============================================================*/
create table KORIDOR (
   ID_KORIDOR           CHAR(6)              not null,
   NAMA_KORIDOR         VARCHAR(50)          not null,
   constraint PK_KORIDOR primary key (ID_KORIDOR)
);

/*==============================================================*/
/* Index: KORIDOR_PK                                            */
/*==============================================================*/
create unique index KORIDOR_PK on KORIDOR (
ID_KORIDOR
);

/*==============================================================*/
/* Table: TAP                                                   */
/*==============================================================*/
create table TAP (
   ID_TAP               CHAR(8)              not null,
   ID_HALTE             CHAR(6)              not null,
   ID_KARTU             CHAR(6)              not null,
   WAKTU_TAP            TIMESTAMP            not null,
   JENIS_TAP            VARCHAR(6)           not null
      constraint CKC_JENIS_TAP_TAP check (JENIS_TAP in ('MASUK','KELUAR')),
   constraint PK_TAP primary key (ID_TAP)
);

/*==============================================================*/
/* Index: TAP_PK                                                */
/*==============================================================*/
create unique index TAP_PK on TAP (
ID_TAP
);

/*==============================================================*/
/* Index: DICATAT_DI_FK                                         */
/*==============================================================*/
create  index DICATAT_DI_FK on TAP (
ID_HALTE
);

/*==============================================================*/
/* Index: MELAKUKAN_FK                                          */
/*==============================================================*/
create  index MELAKUKAN_FK on TAP (
ID_KARTU
);

/*==============================================================*/
/* Table: USERS                                                 */
/*==============================================================*/
create table USERS (
   ID_USER              CHAR(5)              not null,
   EMAIL                VARCHAR(100)         not null,
   PASSWORD             VARCHAR(255)         not null,
   ROLE                 VARCHAR(10)          not null
      constraint CKC_ROLE_USERS check (ROLE in ('operator','admin')),
   constraint PK_USERS primary key (ID_USER),
   constraint AK_EMAIL_UNIQUE_USERS unique (EMAIL)
);

/*==============================================================*/
/* Index: USERS_PK                                              */
/*==============================================================*/
create unique index USERS_PK on USERS (
ID_USER
);

alter table HALTE
   add constraint FK_HALTE_MELEWATI_KORIDOR foreign key (ID_KORIDOR)
      references KORIDOR (ID_KORIDOR)
      on delete restrict on update restrict;

alter table TAP
   add constraint FK_TAP_DICATAT_D_HALTE foreign key (ID_HALTE)
      references HALTE (ID_HALTE)
      on delete restrict on update restrict;

alter table TAP
   add constraint FK_TAP_MELAKUKAN_KARTU foreign key (ID_KARTU)
      references KARTU (ID_KARTU)
      on delete restrict on update restrict;

