import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TablePagination from "@mui/material/TablePagination";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import useMediaQuery from "@mui/material/useMediaQuery";
import { alpha, useTheme } from "@mui/material/styles";
import { Check, CircleAlert, Edit3, KeyRound, Play, Search, ShieldCheck, Shuffle, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { AppCatalogEntry } from "../../appCatalog";
import type { ConnectionTestResult, CurrentKeyState, SecretKeyRecord } from "../../types";
import type { KeyFilterState, OperationPhase } from "../types";
import {
  KEY_LIST_DESKTOP_MIN_WIDTH,
  KEY_TABLE_ROWS_PER_PAGE_OPTIONS,
  filterKeys,
  formatLatency,
  getSwitchDisabledReason,
} from "../utils";

type KeyWorkspaceProps = {
  activeKeyRecord?: SecretKeyRecord;
  connectionResults: Record<number, ConnectionTestResult>;
  currentKey: CurrentKeyState | null;
  initializing: boolean;
  keyRowsPerPage: number;
  keyTablePage: number;
  keys: SecretKeyRecord[];
  onAddKey: () => void;
  onEditKey: (record: SecretKeyRecord) => void;
  onPageChange: (page: number) => void;
  onRowsPerPageChange: (rowsPerPage: number) => void;
  onSwitchKey: (record: SecretKeyRecord) => void;
  onTestKey: (record: SecretKeyRecord) => void;
  refreshing: boolean;
  selectedAppEntry?: AppCatalogEntry;
  switchPhase: OperationPhase;
  switchingKeyId: number | null;
  testingKeyId: number | null;
};

const keyFilters: Array<{ label: string; value: KeyFilterState }> = [
  { label: "全部", value: "all" },
  { label: "当前", value: "current" },
  { label: "可用", value: "enabled" },
  { label: "禁用", value: "disabled" },
  { label: "失败", value: "failed" },
];

const KeyStatusChip = ({ record }: { record: SecretKeyRecord }) => {
  if (record.current) {
    return <Chip color="primary" icon={<Check size={15} />} label="当前" size="small" />;
  }

  return (
    <Chip
      color={record.enabled ? "default" : "warning"}
      icon={record.enabled ? <ShieldCheck size={15} /> : <CircleAlert size={15} />}
      label={record.enabled ? "可用" : "禁用"}
      size="small"
      variant={record.enabled ? "filled" : "outlined"}
    />
  );
};

const EmptyKeysState = ({
  filtered,
  onAddKey,
}: {
  filtered: boolean;
  onAddKey: () => void;
}) => (
  <Stack
    spacing={1}
    sx={{
      alignItems: "center",
      justifyContent: "center",
      minHeight: 260,
      px: 2,
      textAlign: "center",
    }}
  >
    <Box
      sx={(currentTheme) => ({
        alignItems: "center",
        border: "1px solid",
        borderColor: alpha(currentTheme.palette.primary.main, 0.26),
        borderRadius: 2,
        color: "primary.main",
        display: "grid",
        height: 54,
        justifyContent: "center",
        width: 54,
      })}
    >
      <KeyRound size={26} />
    </Box>
    <Typography sx={{ fontWeight: 900 }}>{filtered ? "没有匹配的密钥" : "暂无密钥"}</Typography>
    <Typography color="text.secondary" sx={{ fontSize: 13 }}>
      {filtered ? "调整搜索或筛选条件后再试" : "为当前应用添加第一个可用凭据"}
    </Typography>
    {!filtered ? (
      <Button onClick={onAddKey} startIcon={<KeyRound size={17} />} variant="contained">
        添加密钥
      </Button>
    ) : null}
  </Stack>
);

const KeyRowsSkeleton = () => (
  <Stack spacing={1.25} sx={{ p: 2 }}>
    {Array.from({ length: 5 }).map((_, index) => (
      <Skeleton height={42} key={index} variant="rounded" />
    ))}
  </Stack>
);

export const KeyWorkspace = ({
  activeKeyRecord,
  connectionResults,
  currentKey,
  initializing,
  keyRowsPerPage,
  keyTablePage,
  keys,
  onAddKey,
  onEditKey,
  onPageChange,
  onRowsPerPageChange,
  onSwitchKey,
  onTestKey,
  refreshing,
  selectedAppEntry,
  switchPhase,
  switchingKeyId,
  testingKeyId,
}: KeyWorkspaceProps) => {
  const theme = useTheme();
  const compactLayout = useMediaQuery(theme.breakpoints.down("md"));
  const [searchText, setSearchText] = useState("");
  const [filter, setFilter] = useState<KeyFilterState>("all");

  const filteredKeys = useMemo(
    () => filterKeys(keys, searchText, filter, connectionResults),
    [connectionResults, filter, keys, searchText],
  );
  const pageStart = keyTablePage * keyRowsPerPage;
  const paginatedKeys = filteredKeys.slice(pageStart, pageStart + keyRowsPerPage);
  const hasActiveFilters = Boolean(searchText.trim()) || filter !== "all";

  useEffect(() => {
    if (keyTablePage > 0 && pageStart >= filteredKeys.length) {
      onPageChange(0);
    }
  }, [filteredKeys.length, keyTablePage, onPageChange, pageStart]);

  const renderActions = (record: SecretKeyRecord) => {
    const testResult = connectionResults[record.id];
    const testing = testingKeyId === record.id;
    const switching = switchingKeyId === record.id && switchPhase !== "idle";
    const disabledReason = getSwitchDisabledReason(record, selectedAppEntry);
    const actionDisabled = testing || switching || refreshing;

    return (
      <Stack direction="row" spacing={0.75} sx={{ justifyContent: "flex-end" }}>
        <Tooltip title="编辑密钥">
          <span>
            <IconButton aria-label={`编辑 ${record.name}`} disabled={actionDisabled} onClick={() => onEditKey(record)} size="small">
              <Edit3 size={16} />
            </IconButton>
          </span>
        </Tooltip>
        <Button
          disabled={actionDisabled}
          onClick={() => onTestKey(record)}
          size="small"
          startIcon={testing ? <CircularProgress color="inherit" size={14} /> : <Play size={14} />}
          variant="outlined"
        >
          测试
        </Button>
        <Tooltip title={disabledReason ?? "切换节点"}>
          <span>
            <Button
              disabled={Boolean(disabledReason) || actionDisabled}
              onClick={() => onSwitchKey(record)}
              size="small"
              startIcon={switching ? <CircularProgress color="inherit" size={14} /> : <Shuffle size={14} />}
              variant="contained"
            >
              {switching ? "处理中" : "切换"}
            </Button>
          </span>
        </Tooltip>
        {testResult?.ok === false ? (
          <Tooltip title={testResult.message}>
            <Chip color="error" icon={<X size={14} />} label="测试失败" size="small" />
          </Tooltip>
        ) : null}
      </Stack>
    );
  };

  const renderMobileCard = (record: SecretKeyRecord) => {
    const testResult = connectionResults[record.id];

    return (
      <Paper
        component="article"
        elevation={0}
        key={record.id}
        sx={{
          border: "1px solid",
          borderColor: "divider",
          p: 1.25,
        }}
      >
        <Stack spacing={1}>
          <Stack direction="row" spacing={1} sx={{ alignItems: "flex-start", justifyContent: "space-between" }}>
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontWeight: 900 }}>{record.name}</Typography>
              <Typography color="text.secondary" noWrap sx={{ fontSize: 12 }}>
                {record.masked_key}
              </Typography>
            </Box>
            <KeyStatusChip record={record} />
          </Stack>
          <Typography color="text.secondary" sx={{ fontSize: 12, overflowWrap: "anywhere" }}>
            {record.base_url}
          </Typography>
          <Stack direction="row" sx={{ alignItems: "center", flexWrap: "wrap", gap: 0.75 }}>
            <Chip label={`优先级 ${record.priority}`} size="small" variant="outlined" />
            <Chip label={`权重 ${record.weight}`} size="small" variant="outlined" />
            <Chip
              color={testResult?.ok ? "success" : testResult ? "error" : "default"}
              label={formatLatency(testResult)}
              size="small"
              variant={testResult ? "filled" : "outlined"}
            />
          </Stack>
          {renderActions(record)}
        </Stack>
      </Paper>
    );
  };

  return (
    <Paper
      component="section"
      elevation={0}
      sx={{
        border: "1px solid",
        borderColor: "divider",
        display: "grid",
        gridTemplateRows: "auto minmax(0, 1fr) auto",
        minHeight: 0,
        overflow: "hidden",
      }}
    >
      <Stack
        direction={{ lg: "row", xs: "column" }}
        spacing={1.25}
        sx={{
          borderBottom: "1px solid",
          borderColor: "divider",
          px: { sm: 2, xs: 1.25 },
          py: 1.25,
        }}
      >
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography component="h3" sx={{ fontSize: 17, fontWeight: 900 }}>
            API 密钥列表
          </Typography>
          <Typography color="text.secondary" sx={{ fontSize: 12, overflowWrap: "anywhere" }}>
            当前生效 Key: {currentKey?.masked_key ?? activeKeyRecord?.masked_key ?? "未检测"}
          </Typography>
        </Box>

        <Stack
          direction={{ sm: "row", xs: "column" }}
          spacing={1}
          sx={{ alignItems: { sm: "center", xs: "stretch" }, minWidth: 0 }}
        >
          <TextField
            aria-label="搜索密钥"
            onChange={(event) => {
              setSearchText(event.target.value);
              onPageChange(0);
            }}
            placeholder="搜索名称、Key 或 Base URL"
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <Search size={16} />
                  </InputAdornment>
                ),
              },
            }}
            sx={{ minWidth: { sm: 240, xs: "100%" } }}
            value={searchText}
          />
          <ToggleButtonGroup
            aria-label="密钥状态筛选"
            exclusive
            onChange={(_event, nextFilter: KeyFilterState | null) => {
              if (nextFilter) {
                setFilter(nextFilter);
                onPageChange(0);
              }
            }}
            size="small"
            value={filter}
          >
            {keyFilters.map((item) => (
              <ToggleButton key={item.value} value={item.value}>
                {item.label}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        </Stack>
      </Stack>

      {initializing ? (
        <KeyRowsSkeleton />
      ) : filteredKeys.length === 0 ? (
        <EmptyKeysState filtered={hasActiveFilters || keys.length > 0} onAddKey={onAddKey} />
      ) : compactLayout ? (
        <Stack spacing={1} sx={{ minHeight: 0, overflow: "auto", p: 1.25 }}>
          {paginatedKeys.map(renderMobileCard)}
        </Stack>
      ) : (
        <TableContainer sx={{ minHeight: 0, overflow: "auto" }}>
          <Table aria-label="API 密钥列表" size="small" stickyHeader sx={{ minWidth: KEY_LIST_DESKTOP_MIN_WIDTH }}>
            <TableHead>
              <TableRow>
                <TableCell>名称</TableCell>
                <TableCell>API Key</TableCell>
                <TableCell>Base URL</TableCell>
                <TableCell align="right">优先级</TableCell>
                <TableCell align="right">权重</TableCell>
                <TableCell>状态</TableCell>
                <TableCell>测试</TableCell>
                <TableCell align="right">操作</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {paginatedKeys.map((record) => {
                const testResult = connectionResults[record.id];

                return (
                  <TableRow hover key={record.id}>
                    <TableCell>
                      <Typography sx={{ fontWeight: 900 }}>{record.name}</Typography>
                      <Typography color="text.secondary" sx={{ fontSize: 12 }}>
                        {record.project_name}
                      </Typography>
                    </TableCell>
                    <TableCell>{record.masked_key}</TableCell>
                    <TableCell>
                      <Typography sx={{ maxWidth: 300, overflowWrap: "anywhere" }} variant="body2">
                        {record.base_url}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">{record.priority}</TableCell>
                    <TableCell align="right">{record.weight}</TableCell>
                    <TableCell>
                      <KeyStatusChip record={record} />
                    </TableCell>
                    <TableCell>
                      <Chip
                        color={testResult?.ok ? "success" : testResult ? "error" : "default"}
                        label={formatLatency(testResult)}
                        size="small"
                        variant={testResult ? "filled" : "outlined"}
                      />
                    </TableCell>
                    <TableCell align="right">{renderActions(record)}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      <TablePagination
        component="div"
        count={filteredKeys.length}
        labelDisplayedRows={({ count, from, to }) => `${from}-${to} / ${count}`}
        labelRowsPerPage="每页"
        onPageChange={(_event, nextPage) => onPageChange(nextPage)}
        onRowsPerPageChange={(event) => onRowsPerPageChange(Number.parseInt(event.target.value, 10))}
        page={keyTablePage}
        rowsPerPage={keyRowsPerPage}
        rowsPerPageOptions={KEY_TABLE_ROWS_PER_PAGE_OPTIONS}
      />
    </Paper>
  );
};
