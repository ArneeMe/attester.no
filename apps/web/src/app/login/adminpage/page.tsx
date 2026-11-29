'use client'
import React, { useState } from 'react';
import Link from 'next/link';
import { Box, Button, CircularProgress, Paper, TextField, Typography } from '@mui/material';
import { useUserOrgs } from './UserOrgsProvider';
import { useAdminLang } from '@/util/useAdminLang';
import { redeemInvite } from '@/util/auth';
import { useToast } from '@/components/ToastProvider';

const AdminOrgPicker: React.FC = () => {
    const { orgs, status, refresh } = useUserOrgs();
    const { strings } = useAdminLang();
    const a = strings.admin.picker;
    const toast = useToast();
    const [code, setCode] = useState('');
    const [joining, setJoining] = useState(false);

    const join = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (joining || !code.trim()) return;
        setJoining(true);
        try {
            toast.success(strings.auth.inviteJoined(await redeemInvite(code)));
            setCode('');
            await refresh();
        } catch (err) {
            toast.error((err as Error).message);
        } finally {
            setJoining(false);
        }
    };

    if (status === 'loading') {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', mt: 6 }}>
                <CircularProgress />
            </Box>
        );
    }

    return (
        <Box>
            <Typography variant="h4" gutterBottom>
                {a.title}
            </Typography>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 2 }}>
                {orgs.map((org) => (
                    <Paper key={org.id} sx={{ p: 2 }}>
                        <Button
                            component={Link}
                            href={`/login/adminpage/${org.slug}`}
                            variant="contained"
                            fullWidth
                        >
                            {org.name} ({org.slug})
                            {org.pending ? ` · ${a.pending(org.pending)}` : ''}
                        </Button>
                    </Paper>
                ))}
                {orgs.length === 0 && (
                    <Paper sx={{ p: 3 }}>
                        <Typography>
                            {a.empty}
                        </Typography>
                    </Paper>
                )}
                <Paper sx={{ p: 3 }}>
                    <Typography variant="h6" gutterBottom>{a.codeTitle}</Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{a.codeIntro}</Typography>
                    <Box component="form" onSubmit={join} sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                        <TextField
                            size="small"
                            label={a.codeLabel}
                            value={code}
                            onChange={(e) => setCode(e.target.value.toUpperCase())}
                            disabled={joining}
                            autoComplete="off"
                            slotProps={{ htmlInput: { maxLength: 12, style: { fontFamily: 'monospace', letterSpacing: '0.1em' } } }}
                        />
                        <Button type="submit" variant="outlined" disabled={joining || !code.trim()}>
                            {joining ? <CircularProgress size={20} /> : a.codeButton}
                        </Button>
                    </Box>
                </Paper>
            </Box>
        </Box>
    );
};

export default AdminOrgPicker;
