'use client'

import React from 'react';
import { Box, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material';
import PlatformPage, { Tile } from '../PlatformPage';
import PlatformErrors from '../PlatformErrors';

type Ops = {
    queues: { notices: number; deliveries: Record<string, number> };
    process: { startedAt: string; memoryMb: number };
    traffic: Array<{ route: string; requests: number; clientErrors: number; serverErrors: number; avgMs: number }>;
};

export default function OpsPage() {
    return (
        <PlatformPage<Ops>
            path="/api/v1/admin/ops"
            title={(s) => s.admin.platform.ops.title}
            intro={(s) => s.admin.platform.ops.intro}
            other={{ href: '/admin/tall', label: (s) => s.admin.platform.pages.metricsLink }}
        >
            {(ops, { strings, lang }) => {
                const s = strings.admin.platform.ops;
                return (
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <PlatformErrors strings={strings} lang={lang} />

                        <Box>
                            <Typography variant="h6" gutterBottom>{s.trafficTitle}</Typography>
                            {ops.traffic.length ? (
                                <Table size="small">
                                    <TableHead>
                                        <TableRow>
                                            <TableCell>{s.route}</TableCell>
                                            <TableCell align="right">{s.requests}</TableCell>
                                            <TableCell align="right">{s.clientErrors}</TableCell>
                                            <TableCell align="right">{s.serverErrors}</TableCell>
                                            <TableCell align="right">{s.avgMs}</TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {ops.traffic.map((t) => (
                                            <TableRow key={t.route}>
                                                <TableCell sx={{ fontFamily: 'monospace' }}>{t.route}</TableCell>
                                                <TableCell align="right">{t.requests}</TableCell>
                                                <TableCell align="right">{t.clientErrors}</TableCell>
                                                <TableCell align="right">{t.serverErrors}</TableCell>
                                                <TableCell align="right">{t.avgMs}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            ) : (
                                <Typography color="text.secondary">{s.trafficEmpty}</Typography>
                            )}
                        </Box>

                        <Box>
                            <Typography variant="h6" gutterBottom>{s.systemTitle}</Typography>
                            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
                                <Tile label={s.notices} value={ops.queues.notices} />
                                {Object.entries(ops.queues.deliveries).map(([status, n]) => (
                                    <Tile key={status} label={s.delivery(status)} value={n} />
                                ))}
                                <Tile label={s.startedAt} value={new Date(ops.process.startedAt).toLocaleString(lang === 'en' ? 'en-GB' : 'nb-NO')} />
                                <Tile label={s.memory} value={`${ops.process.memoryMb} MB`} />
                            </Box>
                        </Box>
                    </Box>
                );
            }}
        </PlatformPage>
    );
}
