import type { ReactNode } from "react";
import "../../styles/index.js";
import "./table.css";

export interface DataTableColumn {
  key: string;
  /** Plain text: it also labels each cell when the table is stacked on a narrow screen. */
  header: string;
  /** Right-aligned mono figures. */
  numeric?: boolean;
}

export interface DataTableRow {
  key: string;
  /** The row's name, rendered as its header cell. */
  header: string;
  /** Cell contents by column key. */
  cells: Record<string, ReactNode>;
}

export interface DataTableProps {
  /** Says what the table shows. Always visible. */
  caption: string;
  /** Heading of the first column, the one that names the rows: "Terrace". */
  rowHeader: string;
  columns: DataTableColumn[];
  rows: DataTableRow[];
}

/**
 * Values that are read across rows and down columns. Every row has a header cell and the table has
 * a caption, so a cell is announced with what it belongs to. When it does not fit, each row
 * becomes a labelled block; the ARIA roles keep the table structure when that happens.
 * <DataTable caption="Water by terrace" rowHeader="Terrace" columns={columns} rows={rows} />
 */
export function DataTable({ caption, rowHeader, columns, rows }: DataTableProps) {
  return (
    <div className="k-table-wrap">
      <table className="k-table" role="table">
        <caption>{caption}</caption>
        <thead role="rowgroup">
          <tr role="row">
            <th role="columnheader" scope="col">
              {rowHeader}
            </th>
            {columns.map((column) => (
              <th key={column.key} role="columnheader" scope="col" data-numeric={column.numeric || undefined}>
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map((row) => (
            <tr key={row.key} role="row">
              <th role="rowheader" scope="row">
                {row.header}
              </th>
              {columns.map((column) => (
                <td key={column.key} role="cell" data-label={column.header} data-numeric={column.numeric || undefined}>
                  {row.cells[column.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
