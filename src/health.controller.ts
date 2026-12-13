import { Controller, Get } from '@nestjs/common'
import { pool } from './db/database.js'

@Controller('health')
export class HealthController {
    @Get() async ready() {
        await pool.query('select 1')
        return { status: 'ready' }
    }
}
